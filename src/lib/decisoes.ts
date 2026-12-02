import {
  adicionarCliente,
  atribuirVendasDoNome,
  atualizarCliente,
  excluirVenda,
  lerConfig,
  listarVendasCliente,
  listarVendasManuais,
  obterCliente,
  removerPendencia,
  salvarConfig,
  vincularNome,
  type Cliente,
  type Pendencia,
  type Venda,
} from "../db/db";
import { mudancasDaCompra } from "./acoes";
import { hoje } from "./datas";

/* ---------- Nomes do relatório sem cliente ---------- */

/** Cria o cliente na carteira a partir do nome do relatório. */
export async function adicionarPendenciaNaCarteira(p: Pendencia): Promise<number> {
  const id = await adicionarCliente({
    empresa: p.nomeRelatorio.toUpperCase(),
    razaoSocial: "",
    cnpjCpf: "",
    tipoDocumento: "",
    matrizFilial: "",
    grupo: "",
    contatoNome: "",
    telefone: "",
    telefone2: "",
    cidade: p.cidade.toUpperCase(),
    uf: p.uf,
    vip: false,
    equipamento: "",
    segmento: "",
    segmentoOutro: "",
    interesseEquipamento: false,
    observacoes: "Cadastrado pelo relatório de vendas.",
    arquivado: 0,
    dataCadastro: hoje(),
    proximoContato: null,
    ultimaInteracao: null,
    ultimaCompra: p.ultimaCompra,
    situacaoInicial: "",
    registroData: p.ultimaCompra,
    cicloDias: null,
  });
  await vincularNome(p.nomeRelatorio, id);
  await atribuirVendasDoNome(p.nomeRelatorio, id);
  await removerPendencia(p.nomeRelatorio);
  return id;
}

/** Liga o nome do relatório a um cliente que já está na carteira (o sistema lembra). */
export async function vincularPendencia(p: Pendencia, clienteId: number) {
  await vincularNome(p.nomeRelatorio, clienteId);
  await atribuirVendasDoNome(p.nomeRelatorio, clienteId);
  const c = await obterCliente(clienteId);
  if (c) {
    const mudancas = mudancasDaCompra(c, p.ultimaCompra);
    if (Object.keys(mudancas).length) await atualizarCliente(clienteId, mudancas);
  }
  await removerPendencia(p.nomeRelatorio);
}

/* ---------- Cliente arquivado que voltou a comprar ---------- */

export function arquivadosQueCompraram(clientes: Cliente[]): Cliente[] {
  return clientes.filter(
    (c) => c.arquivado && c.ultimaCompra && c.ultimaCompra > (c.arquivadoEm ?? "0000-00-00"),
  );
}

export async function reativarArquivado(id: number) {
  await atualizarCliente(id, { arquivado: 0, arquivadoEm: null });
}

export async function manterArquivado(c: Cliente) {
  // Só pergunta de novo se houver compra depois desta.
  await atualizarCliente(c.id!, { arquivadoEm: c.ultimaCompra ?? hoje() });
}

/* ---------- Compra registrada à mão que apareceu no relatório ---------- */

export interface ManualRepetida {
  manual: Venda;
  doRelatorio: Venda[];
}

export async function manuaisQueApareceram(): Promise<ManualRepetida[]> {
  const mantidas = new Set(await lerConfig<number[]>("manuaisMantidas", []));
  const manuais = (await listarVendasManuais()).filter((m) => m.clienteId !== null && !mantidas.has(m.id!));
  const porCliente = new Map<number, Venda[]>();
  const resultado: ManualRepetida[] = [];
  for (const m of manuais) {
    const id = m.clienteId!;
    if (!porCliente.has(id)) porCliente.set(id, await listarVendasCliente(id));
    const doRelatorio = porCliente.get(id)!.filter((v) => !v.manual && v.data >= m.data);
    if (doRelatorio.length) resultado.push({ manual: m, doRelatorio });
  }
  return resultado;
}

export async function substituirManual(m: Venda) {
  await excluirVenda(m.id!);
}

export async function manterManual(m: Venda) {
  const mantidas = await lerConfig<number[]>("manuaisMantidas", []);
  await salvarConfig("manuaisMantidas", [...mantidas, m.id!]);
}
