import {
  adicionarContato,
  adicionarVenda,
  atualizarCliente,
  obterCliente,
  type Cliente,
  type DataISO,
} from "../db/db";
import { hoje, horaAgora } from "./datas";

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
  if (!c.ultimaCompra || data > c.ultimaCompra) mudancas.ultimaCompra = data;
  if (!c.registroData || data > c.registroData) {
    mudancas.registroData = data;
    mudancas.registroDecidido = null;
  }
  return mudancas;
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

export async function arquivarCliente(id: number, arquivar: boolean) {
  await atualizarCliente(id, arquivar ? { arquivado: 1, arquivadoEm: hoje() } : { arquivado: 0, arquivadoEm: null });
}
