import type { Cliente, DataISO } from "../db/db";
import { deISO, diasEntre, hoje, nomeMes, paraISO, somarDias } from "./datas";
import { normalizar } from "./texto";

/** Depois de 90 dias corridos sem comprar, o cliente vira inativo. */
export const DIAS_PARA_INATIVO = 90;
/** O registro do cliente vale 90 dias e só uma compra renova. */
export const VALIDADE_REGISTRO = 90;
export const AVISO_REGISTRO = 15;
export const DIAS_SEM_CONTATO = 30;

/** PROSPECT = ainda não comprou (lead). SUSPENSO = CNPJ cancelado, marcado à mão. */
export type Situacao = "ATIVO" | "INATIVO" | "PROSPECT" | "SUSPENSO";

export const SITUACOES: Situacao[] = ["ATIVO", "INATIVO", "PROSPECT", "SUSPENSO"];

/** Última compra de cada grupo: se qualquer empresa do grupo comprar, o grupo todo fica ativo. */
export function ultimasComprasPorGrupo(clientes: Cliente[]): Map<string, DataISO> {
  const mapa = new Map<string, DataISO>();
  for (const c of clientes) {
    const grupo = normalizar(c.grupo);
    if (!grupo || !c.ultimaCompra) continue;
    const atual = mapa.get(grupo);
    if (!atual || c.ultimaCompra > atual) mapa.set(grupo, c.ultimaCompra);
  }
  return mapa;
}

export function ultimaCompraEfetiva(c: Cliente, grupos: Map<string, DataISO>): DataISO | null {
  const doGrupo = grupos.get(normalizar(c.grupo)) ?? null;
  if (!c.ultimaCompra) return doGrupo;
  if (!doGrupo) return c.ultimaCompra;
  return doGrupo > c.ultimaCompra ? doGrupo : c.ultimaCompra;
}

export function calcularSituacao(c: Cliente, grupos: Map<string, DataISO>, dia = hoje()): Situacao {
  if (c.suspenso) return "SUSPENSO";
  const compra = ultimaCompraEfetiva(c, grupos);
  // Depois da primeira compra, a situação vem das compras (o prospect vira ativo sozinho).
  if (compra) return diasEntre(compra, dia) > DIAS_PARA_INATIVO ? "INATIVO" : "ATIVO";
  if (c.situacaoInicial === "PROSPECT") return "PROSPECT";
  return c.situacaoInicial === "ATIVO" ? "ATIVO" : "INATIVO";
}

export function vencimentoRegistro(c: Cliente): DataISO | null {
  return c.registroData ? somarDias(c.registroData, VALIDADE_REGISTRO) : null;
}

export type EstadoRegistro = "ok" | "vencendo" | "vencido" | "sem";

export function estadoRegistro(c: Cliente, dia = hoje()): EstadoRegistro {
  const vence = vencimentoRegistro(c);
  if (!vence) return "sem";
  const faltam = diasEntre(dia, vence);
  if (faltam < 0) return "vencido";
  if (faltam <= AVISO_REGISTRO) return "vencendo";
  return "ok";
}

/** Dias desde o último contato registrado (ou desde o cadastro, se nunca houve contato). */
export function diasSemContato(c: Cliente, dia = hoje()): number {
  return diasEntre(c.ultimaInteracao ?? c.dataCadastro, dia);
}

/* ---------- Meta: o ciclo vai do dia 24 ao dia 23 e leva o nome do mês em que termina ---------- */

export interface CicloMeta {
  id: string; // "2026-12"
  nome: string; // "Dezembro/2026"
  inicio: DataISO;
  fim: DataISO;
}

export function cicloDaData(iso: DataISO): CicloMeta {
  const d = deISO(iso);
  let ano = d.getFullYear();
  let mes = d.getMonth() + 1; // mês em que o ciclo termina
  if (d.getDate() >= 24) {
    mes += 1;
    if (mes === 13) {
      mes = 1;
      ano += 1;
    }
  }
  return cicloPorId(`${ano}-${String(mes).padStart(2, "0")}`);
}

export function cicloPorId(id: string): CicloMeta {
  const [ano, mes] = id.split("-").map(Number);
  const fim = paraISO(new Date(ano, mes - 1, 23));
  const inicio = paraISO(new Date(ano, mes - 2, 24));
  return { id, nome: `${nomeMes(mes)}/${ano}`, inicio, fim };
}

export function cicloAnterior(c: CicloMeta): CicloMeta {
  return cicloDaData(somarDias(c.inicio, -1));
}

/** Dias corridos que faltam no ciclo, contando hoje. */
export function diasRestantes(c: CicloMeta, dia = hoje()): number {
  if (dia > c.fim) return 0;
  const de = dia < c.inicio ? c.inicio : dia;
  return diasEntre(de, c.fim) + 1;
}
