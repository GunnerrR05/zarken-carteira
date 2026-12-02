import { db, type Cliente, type DataISO } from "../db/db";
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
  await db.transaction("rw", db.contatos, db.clientes, async () => {
    await db.contatos.add({ clienteId, data: dia, hora: horaAgora(), ...dados });
    await db.clientes.update(clienteId, { ultimaInteracao: dia, proximoContato: dados.proximoContato });
  });
}

/** Aplica uma compra ao cliente: atualiza a última compra e renova o registro de 90 dias. */
export async function aplicarCompraNoCliente(c: Cliente, data: DataISO) {
  const mudancas: Partial<Cliente> = {};
  if (!c.ultimaCompra || data > c.ultimaCompra) mudancas.ultimaCompra = data;
  if (!c.registroData || data > c.registroData) {
    mudancas.registroData = data;
    mudancas.registroDecidido = null;
  }
  if (Object.keys(mudancas).length) await db.clientes.update(c.id!, mudancas);
}

/**
 * Compra registrada à mão (cliente inativo que voltou a comprar).
 * Conta na meta de forma provisória até o relatório trazer a compra.
 */
export async function registrarCompraManual(
  c: Cliente,
  dados: { data: DataISO; total: number; tipo: string; descricao: string },
) {
  await db.transaction("rw", db.vendas, db.clientes, async () => {
    await db.vendas.add({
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
    const atual = await db.clientes.get(c.id!);
    if (atual) await aplicarCompraNoCliente(atual, dados.data);
  });
}

export async function arquivarCliente(id: number, arquivar: boolean) {
  await db.clientes.update(id, { arquivado: arquivar ? 1 : 0 });
}
