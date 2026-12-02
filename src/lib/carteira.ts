import { useLiveQuery } from "dexie-react-hooks";
import { listarClientes, type Cliente, type DataISO } from "../db/db";
import { diasEntre, formatarDiaMes, hoje, somarDias } from "./datas";
import {
  DIAS_PARA_INATIVO,
  DIAS_SEM_CONTATO,
  calcularSituacao,
  diasSemContato,
  estadoRegistro,
  ultimaCompraEfetiva,
  ultimasComprasPorGrupo,
  vencimentoRegistro,
  type EstadoRegistro,
  type Situacao,
} from "./regras";
import { normalizar, somenteDigitos } from "./texto";

/** Cliente com tudo o que é calculado na hora (situação, atrasos, registro). */
export interface ClienteInfo {
  c: Cliente;
  id: number;
  situacao: Situacao;
  ultimaCompra: DataISO | null;
  diasSemComprar: number | null;
  diasSemContato: number;
  atrasado: boolean;
  contatoHoje: boolean;
  semContato30: boolean;
  registro: EstadoRegistro;
  venceRegistro: DataISO | null;
  /** Dia em que virou (ou vai virar) inativo pela regra dos 90 dias. */
  viraInativoEm: DataISO | null;
}

export function montarInfo(clientes: Cliente[], dia = hoje()): ClienteInfo[] {
  const grupos = ultimasComprasPorGrupo(clientes);
  return clientes.map((c) => {
    const ultimaCompra = ultimaCompraEfetiva(c, grupos);
    const prox = c.proximoContato;
    const semContato = diasSemContato(c, dia);
    const viraInativoEm = ultimaCompra ? somarDias(ultimaCompra, DIAS_PARA_INATIVO + 1) : null;
    return {
      c,
      id: c.id!,
      situacao: calcularSituacao(c, grupos, dia),
      ultimaCompra,
      diasSemComprar: ultimaCompra ? diasEntre(ultimaCompra, dia) : null,
      diasSemContato: semContato,
      atrasado: !!prox && prox < dia,
      contatoHoje: prox === dia,
      semContato30: (!prox || prox < dia) && semContato >= DIAS_SEM_CONTATO,
      registro: estadoRegistro(c, dia),
      venceRegistro: vencimentoRegistro(c),
      viraInativoEm,
    };
  });
}

/** Lista da carteira, sempre atualizada quando o banco muda. */
export function useCarteira(incluirArquivados = false): ClienteInfo[] | undefined {
  return useLiveQuery(async () => {
    const todos = await listarClientes();
    // A situação do grupo considera também empresas arquivadas.
    const info = montarInfo(todos);
    return incluirArquivados ? info : info.filter((i) => !i.c.arquivado);
  }, [incluirArquivados]);
}

/** Texto da coluna "Próximo Contato". */
export function textoProximoContato(i: ClienteInfo, dia = hoje()): { texto: string; alerta: boolean } {
  const prox = i.c.proximoContato;
  if (prox && prox < dia) return { texto: `Atrasado (${formatarDiaMes(prox)})`, alerta: true };
  if (prox === dia) return { texto: "Hoje", alerta: false };
  if (i.semContato30) return { texto: `Sem contato há ${DIAS_SEM_CONTATO}+ dias`, alerta: true };
  if (prox) {
    const [a, m, d] = prox.split("-");
    return { texto: `${d}/${m}/${a}`, alerta: false };
  }
  return { texto: "—", alerta: false };
}

/** Ordem de urgência: atrasados, hoje, sem contato, próximas datas, sem data. */
export function ordemUrgencia(i: ClienteInfo, dia = hoje()): string {
  const prox = i.c.proximoContato;
  if (prox && prox < dia) return `0-${prox}`;
  if (prox === dia) return "1";
  if (i.semContato30) return `2-${String(9999 - i.diasSemContato).padStart(4, "0")}`;
  if (prox) return `3-${prox}`;
  return "4";
}

export function combinaBusca(i: ClienteInfo, busca: string): boolean {
  const t = normalizar(busca);
  if (!t) return true;
  const digitos = somenteDigitos(busca);
  const c = i.c;
  if (normalizar(c.empresa).includes(t) || normalizar(c.razaoSocial).includes(t) || normalizar(c.contatoNome).includes(t)) {
    return true;
  }
  if (digitos.length >= 3) {
    return (
      somenteDigitos(c.cnpjCpf).includes(digitos) ||
      c.telefone.includes(digitos) ||
      c.telefone2.includes(digitos)
    );
  }
  return false;
}

export function cidadeUf(c: Cliente): string {
  if (!c.cidade && !c.uf) return "—";
  return [c.cidade, c.uf].filter(Boolean).join("/");
}
