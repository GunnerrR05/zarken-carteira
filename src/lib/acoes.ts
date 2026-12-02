import {
  adicionarContato,
  adicionarVenda,
  atualizarCliente,
  obterCliente,
  type Cliente,
  type DataISO,
  type OfertaSuprimentos,
  type Reativacao,
} from "../db/db";
import { diasEntre, hoje, horaAgora } from "./datas";
import { DIAS_PARA_INATIVO } from "./regras";

export const TIPOS_CONTATO = ["WhatsApp", "Ligação", "Visita", "E-mail"];
export const RESULTADOS_CONTATO = [
  "Sem resposta",
  "Retornar depois",
  "Interessado",
  "Pediu orçamento",
  "Comprou",
  "Sem interesse",
];
export const CATEGORIAS_COMPRA = ["TINTA", "PAPEL", "CONSUMÍVEIS", "PEÇA", "OUTRO"];

export async function registrarContato(
  clienteId: number,
  dados: { tipo: string; resultado: string; observacao: string; proximoContato: DataISO },
) {
  const dia = hoje();
  await adicionarContato({ clienteId, data: dia, hora: horaAgora(), ...dados });
  await atualizarCliente(clienteId, { ultimaInteracao: dia, proximoContato: dados.proximoContato });
}

/** Mudanças que uma compra causa no cliente: última compra e renovação do registro de 90 dias. */
export function mudancasDaCompra(c: Cliente, data: DataISO): Partial<Cliente> {
  const mudancas: Partial<Cliente> = {};
  if (!c.ultimaCompra || data > c.ultimaCompra) {
    mudancas.ultimaCompra = data;
    // Era inativo e comprou depois de entrar na carteira dela: conta como reativado.
    const inativoAntes = c.ultimaCompra
      ? diasEntre(c.ultimaCompra, data) > DIAS_PARA_INATIVO
      : // Primeira compra de um prospect não é reativação (ele só passa a ser ativo).
        c.situacaoInicial === "INATIVO" && data >= c.dataCadastro;
    if (inativoAntes) {
      mudancas.reativacao = { ...reativacaoDe(c), status: "Reativado", reativadoEm: data };
    }
    // Comprou depois de uma oferta de suprimentos.
    if (c.suprimentos?.ultimaOferta && data >= c.suprimentos.ultimaOferta) {
      mudancas.suprimentos = { ...c.suprimentos, resultado: "Comprou", adiadoAte: null, compradoEm: data };
    }
  }
  if (!c.registroData || data > c.registroData) {
    mudancas.registroData = data;
    mudancas.registroDecidido = null;
  }
  return mudancas;
}

export function reativacaoDe(c: Cliente): Reativacao {
  return (
    c.reativacao ?? {
      status: "Não iniciado",
      tentativas: 0,
      ultimaTentativa: null,
      motivo: "",
      reativadoEm: null,
      perdidoEm: null,
    }
  );
}

export function ofertaDe(c: Cliente): OfertaSuprimentos {
  return c.suprimentos ?? { ultimaOferta: null, resultado: "", adiadoAte: null };
}

/** Tentativa de reativação: conta a tentativa e marca "Em contato". */
export async function registrarTentativa(c: Cliente) {
  const r = reativacaoDe(c);
  await atualizarCliente(c.id!, {
    reativacao: {
      ...r,
      status: r.status === "Reativado" || r.status === "Perdido" ? r.status : "Em contato",
      tentativas: r.tentativas + 1,
      ultimaTentativa: hoje(),
    },
  });
}

export async function marcarReativacao(c: Cliente, status: "Reativado" | "Perdido" | "Não iniciado", motivo?: string) {
  const r = reativacaoDe(c);
  await atualizarCliente(c.id!, {
    reativacao: {
      ...r,
      status,
      motivo: motivo ?? r.motivo,
      reativadoEm: status === "Reativado" ? hoje() : r.reativadoEm,
      perdidoEm: status === "Perdido" ? hoje() : null,
    },
  });
}

/** "Comprou" na tela de Suprimentos: a oferta deu certo, mesmo sem oferta registrada antes. */
export async function marcarComprouOferta(clienteId: number, data: DataISO) {
  const c = await obterCliente(clienteId);
  if (!c) return;
  await atualizarCliente(clienteId, {
    suprimentos: { ...ofertaDe(c), resultado: "Comprou", adiadoAte: null, compradoEm: data },
  });
}

export async function registrarOferta(c: Cliente) {
  await atualizarCliente(c.id!, { suprimentos: { ultimaOferta: hoje(), resultado: "Ofertado", adiadoAte: null } });
}

export async function adiarOferta(c: Cliente, ate: DataISO) {
  await atualizarCliente(c.id!, { suprimentos: { ...ofertaDe(c), resultado: "Adiado", adiadoAte: ate } });
}

export async function alterarCiclo(c: Cliente, dias: number | null) {
  await atualizarCliente(c.id!, { cicloDias: dias });
}

/**
 * Compra registrada à mão (cliente inativo que voltou a comprar).
 * Conta na meta de forma provisória até o relatório trazer a compra.
 */
export async function registrarCompraManual(
  c: Cliente,
  dados: { data: DataISO; total: number; tipo: string; descricao: string },
) {
  await adicionarVenda({
    chave: `manual-${Date.now()}-${c.id}`,
    importacaoId: null,
    manual: 1,
    clienteId: c.id!,
    nomeRelatorio: c.empresa,
    data: dados.data,
    filial: "",
    notaFiscal: "",
    codItem: "",
    descricao: dados.descricao || "Compra registrada à mão",
    tipo: dados.tipo,
    linha: "",
    quantidade: 0,
    medidaTotal: 0,
    total: dados.total,
    cidade: c.cidade,
    uf: c.uf,
  });
  const atual = await obterCliente(c.id!);
  if (atual) {
    const mudancas = mudancasDaCompra(atual, dados.data);
    if (Object.keys(mudancas).length) await atualizarCliente(c.id!, mudancas);
  }
}

/** Suspender: marca como suspenso e arquiva (fica guardado só para consulta). */
export async function suspenderCliente(id: number, suspender: boolean) {
  await atualizarCliente(
    id,
    suspender ? { suspenso: true, arquivado: 1, arquivadoEm: hoje() } : { suspenso: false, arquivado: 0, arquivadoEm: null },
  );
}

export async function arquivarCliente(id: number, arquivar: boolean) {
  await atualizarCliente(id, arquivar ? { arquivado: 1, arquivadoEm: hoje() } : { arquivado: 0, arquivadoEm: null });
}
