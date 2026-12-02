import Dexie, { type EntityTable } from "dexie";
import { cifrar, decifrar, digital, type Cifra } from "../lib/cofre";
import { normalizar } from "../lib/texto";

/** Datas são guardadas como texto "AAAA-MM-DD". */
export type DataISO = string;

export const SEGMENTOS = ["COMUNICAÇÃO VISUAL", "SUBLIMAÇÃO", "DTG", "DTF", "UV", "OUTROS"] as const;

export const CATEGORIAS_DASHBOARD = ["TINTA", "PAPEL", "CONSUMÍVEIS", "PEÇA"] as const;

/* =====================================================================
 * Tipos usados pelo app (dados já abertos, na memória).
 * ===================================================================== */

export interface Cliente {
  id?: number;
  empresa: string; // nome curto (é o nome que aparece no relatório de vendas)
  razaoSocial: string;
  cnpjCpf: string;
  tipoDocumento: "CNPJ" | "CPF" | "";
  matrizFilial: string;
  grupo: string;
  contatoNome: string;
  telefone: string; // principal (WhatsApp), só dígitos
  telefone2: string;
  cidade: string;
  uf: string;
  vip: boolean;
  equipamento: string;
  segmento: string;
  segmentoOutro: string;
  interesseEquipamento: boolean;
  observacoes: string;
  arquivado: 0 | 1;
  dataCadastro: DataISO;
  proximoContato: DataISO | null;
  ultimaInteracao: DataISO | null;
  /** Última compra conhecida deste cliente (relatório ou registro manual). */
  ultimaCompra: DataISO | null;
  /** Situação vinda da planilha inicial; vale só enquanto não houver data de compra. */
  situacaoInicial: "ATIVO" | "INATIVO" | "";
  /** Último registro de 90 dias (planilha inicial ou última compra). */
  registroData: DataISO | null;
  /** Ciclo de compra de suprimentos escolhido pela Anna (null = usar o sugerido). */
  cicloDias: number | null;
  /** Vencimento de registro que a Anna já respondeu ("manter na carteira"). */
  registroDecidido?: DataISO | null;
}

export interface Contato {
  id?: number;
  clienteId: number;
  data: DataISO;
  hora: string;
  tipo: string;
  resultado: string;
  observacao: string;
  proximoContato: DataISO | null;
}

export interface Venda {
  id?: number;
  /** Identifica a linha do relatório para não somar duas vezes. */
  chave: string;
  importacaoId: number | null; // null = registrada à mão
  manual: 0 | 1;
  clienteId: number | null;
  nomeRelatorio: string;
  data: DataISO;
  filial: string;
  notaFiscal: string;
  codItem: string;
  descricao: string;
  tipo: string; // TINTA, PAPEL, CONSUMÍVEIS, PEÇA, VINIL...
  linha: string;
  quantidade: number;
  medidaTotal: number;
  total: number;
  cidade: string;
  uf: string;
}

export interface Importacao {
  id?: number;
  importadoEm: string; // data e hora
  arquivo: string;
  periodoInicio: DataISO | null;
  periodoFim: DataISO | null;
  linhasNovas: number;
  linhasRepetidas: number;
  valorNovo: number;
}

export interface Meta {
  ciclo: string; // "2026-12" = 24/11/2026 a 23/12/2026
  valor: number;
}

export interface Configuracao {
  chave: string;
  valor: unknown;
}

/* =====================================================================
 * Como fica gravado no computador: tudo dentro de "x" é criptografado.
 * Fora de "x" ficam só números internos e impressões digitais (HMAC).
 * ===================================================================== */

interface ClienteGuardado {
  id?: number;
  x: Cifra;
}
interface ContatoGuardado {
  id?: number;
  clienteId: number;
  x: Cifra;
}
interface VendaGuardada {
  id?: number;
  chave: string; // impressão digital da linha do relatório
  clienteId: number | null;
  importacaoId: number | null;
  manual: 0 | 1;
  x: Cifra;
}
interface ImportacaoGuardada {
  id?: number;
  x: Cifra;
}
interface VinculoGuardado {
  nome: string; // impressão digital do nome do relatório
  clienteId: number;
}
interface MetaGuardada {
  ciclo: string;
  x: Cifra;
}

class BancoCarteira extends Dexie {
  clientes!: EntityTable<ClienteGuardado, "id">;
  contatos!: EntityTable<ContatoGuardado, "id">;
  vendas!: EntityTable<VendaGuardada, "id">;
  importacoes!: EntityTable<ImportacaoGuardada, "id">;
  vinculos!: EntityTable<VinculoGuardado, "nome">;
  metas!: EntityTable<MetaGuardada, "ciclo">;
  configuracoes!: EntityTable<Configuracao, "chave">;

  constructor() {
    super("zarken-carteira-cofre");
    this.version(1).stores({
      clientes: "++id",
      contatos: "++id, clienteId",
      vendas: "++id, &chave, clienteId, importacaoId, manual",
      importacoes: "++id",
      vinculos: "nome, clienteId",
      metas: "ciclo",
      configuracoes: "chave",
    });
  }
}

export const db = new BancoCarteira();

// Banco antigo (sem criptografia, só de testes): é apagado.
Dexie.delete("zarken-carteira").catch(() => {});

/* ---------- Configurações (não são dados de clientes; ficam abertas) ---------- */

export async function lerConfig<T>(chave: string, padrao: T): Promise<T> {
  const item = await db.configuracoes.get(chave);
  return item === undefined ? padrao : (item.valor as T);
}

export async function salvarConfig(chave: string, valor: unknown) {
  await db.configuracoes.put({ chave, valor });
}

/** Pede ao Chrome para não apagar os dados sozinho. */
export async function pedirArmazenamentoPermanente() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    /* sem suporte: o backup cobre */
  }
}

/* ---------- Clientes ---------- */

export async function listarClientes(): Promise<Cliente[]> {
  const guardados = await db.clientes.toArray();
  return Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Cliente>(g.x)), id: g.id })));
}

export async function obterCliente(id: number): Promise<Cliente | undefined> {
  const g = await db.clientes.get(id);
  return g ? { ...(await decifrar<Cliente>(g.x)), id: g.id } : undefined;
}

export async function adicionarCliente(c: Omit<Cliente, "id">): Promise<number> {
  return (await db.clientes.add({ x: await cifrar(c) })) as number;
}

export async function atualizarCliente(id: number, mudancas: Partial<Cliente>) {
  const atual = await obterCliente(id);
  if (!atual) return;
  const { id: _ignorar, ...resto } = { ...atual, ...mudancas };
  void _ignorar;
  await db.clientes.put({ id, x: await cifrar(resto) });
}

/** Grava vários clientes de uma vez (criptografa antes de abrir a transação). */
export async function gravarClientes(lista: Cliente[]) {
  const guardados = await Promise.all(
    lista.map(async ({ id, ...resto }) => ({ ...(id ? { id } : {}), x: await cifrar(resto) })),
  );
  await db.clientes.bulkPut(guardados);
}

/* ---------- Contatos ---------- */

export async function listarContatos(clienteId: number): Promise<Contato[]> {
  const guardados = await db.contatos.where("clienteId").equals(clienteId).toArray();
  const abertos = await Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Contato>(g.x)), id: g.id })));
  return abertos.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
}

export async function adicionarContato(c: Omit<Contato, "id">) {
  await db.contatos.add({ clienteId: c.clienteId, x: await cifrar(c) });
}

/* ---------- Vendas ---------- */

export async function listarVendasCliente(clienteId: number): Promise<Venda[]> {
  const guardadas = await db.vendas.where("clienteId").equals(clienteId).toArray();
  const abertas = await Promise.all(guardadas.map(async (g) => ({ ...(await decifrar<Venda>(g.x)), id: g.id })));
  return abertas.sort((a, b) => b.data.localeCompare(a.data));
}

export async function adicionarVenda(v: Omit<Venda, "id">): Promise<number> {
  return (await db.vendas.add({
    chave: await digital(v.chave),
    clienteId: v.clienteId,
    importacaoId: v.importacaoId,
    manual: v.manual,
    x: await cifrar(v),
  })) as number;
}

/* ---------- Vínculos (nome do relatório → cliente) ---------- */

export async function digitalNome(nomeRelatorio: string): Promise<string> {
  return digital(`nome:${normalizar(nomeRelatorio)}`);
}

export async function vincularNome(nomeRelatorio: string, clienteId: number) {
  await db.vinculos.put({ nome: await digitalNome(nomeRelatorio), clienteId });
}

export async function clienteDoNome(nomeRelatorio: string): Promise<number | undefined> {
  return (await db.vinculos.get(await digitalNome(nomeRelatorio)))?.clienteId;
}
