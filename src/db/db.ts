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
  /** Situação vinda da planilha/cadastro; vale enquanto não houver compra. "PROSPECT" = ainda não comprou. */
  situacaoInicial: "ATIVO" | "INATIVO" | "PROSPECT" | "";
  /** Suspenso: CNPJ cancelado / não trabalha mais com isso. Fica arquivado, só para consulta. */
  suspenso?: boolean;
  /** Último registro de 90 dias (planilha inicial ou última compra). */
  registroData: DataISO | null;
  /** Ciclo de compra de suprimentos escolhido pela Anna (null = usar o sugerido). */
  cicloDias: number | null;
  /** Vencimento de registro que a Anna já respondeu ("manter na carteira"). */
  registroDecidido?: DataISO | null;
  /** Quando foi arquivado (compra depois disso faz o sistema perguntar se volta). */
  arquivadoEm?: DataISO | null;
  /** Campanha de reativação (clientes inativos). */
  reativacao?: Reativacao;
  /** Ofertas de suprimentos (clientes ativos). */
  suprimentos?: OfertaSuprimentos;
}

export type StatusReativacao = "Não iniciado" | "Em contato" | "Reativado" | "Perdido";

export interface Reativacao {
  status: StatusReativacao;
  tentativas: number;
  ultimaTentativa: DataISO | null;
  motivo: string;
  reativadoEm: DataISO | null;
  perdidoEm: DataISO | null;
}

export interface OfertaSuprimentos {
  ultimaOferta: DataISO | null;
  resultado: "" | "Ofertado" | "Comprou" | "Adiado";
  adiadoAte: DataISO | null;
  /** Data da compra que veio depois da oferta (conta no cartão "Compraram após a oferta"). */
  compradoEm?: DataISO | null;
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
  /** Código Epson do produto (coluna SKU). Vendas importadas antes desta versão podem não ter. */
  sku?: string;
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
  nome: string; // impressão digital do nome do cliente no relatório
  data: DataISO; // fica aberta para somar a meta do período sem abrir tudo
  clienteId: number | null;
  importacaoId: number | null;
  manual: 0 | 1;
  x: Cifra;
}
/** Nome do relatório que ainda não foi ligado a um cliente da carteira. */
export interface Pendencia {
  nomeRelatorio: string;
  cidade: string;
  uf: string;
  linhas: number;
  total: number;
  ultimaCompra: DataISO;
}
interface PendenciaGuardada {
  nome: string; // impressão digital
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
/** Mensagem copiada para um cliente (para "Ver quem já recebeu"). */
export interface Envio {
  id?: number;
  clienteId: number;
  modeloId: string;
  modeloNome: string;
  versao: number;
  data: DataISO;
  hora: string;
}
interface EnvioGuardado {
  id?: number;
  clienteId: number;
  modeloId: string;
  x: Cifra;
}
export type StatusCompromisso = "Agendado" | "Concluído" | "Cancelado";
export interface Compromisso {
  id?: number;
  titulo: string;
  data: DataISO;
  hora: string; // "" = dia inteiro
  clienteId: number | null;
  local: string;
  observacoes: string;
  status: StatusCompromisso;
  /** Minutos antes para avisar (null = sem lembrete). */
  lembreteMin: number | null;
  avisado?: boolean;
}
interface CompromissoGuardado {
  id?: number;
  data: DataISO;
  x: Cifra;
}
/**
 * CRM registrado no sistema da empresa: com ele o cliente inativo fica com a Anna por 90 dias.
 * A empresa pode ser um cliente da carteira (clienteId) ou só um nome digitado.
 */
export interface RegistroCrm {
  id?: number;
  empresa: string;
  clienteId: number | null;
  /** Dia em que ela registrou o CRM (a contagem dos 90 dias começa aqui). */
  data: DataISO;
}
interface RegistroCrmGuardado {
  id?: number;
  x: Cifra;
}

class BancoCarteira extends Dexie {
  clientes!: EntityTable<ClienteGuardado, "id">;
  contatos!: EntityTable<ContatoGuardado, "id">;
  vendas!: EntityTable<VendaGuardada, "id">;
  importacoes!: EntityTable<ImportacaoGuardada, "id">;
  vinculos!: EntityTable<VinculoGuardado, "nome">;
  metas!: EntityTable<MetaGuardada, "ciclo">;
  pendencias!: EntityTable<PendenciaGuardada, "nome">;
  envios!: EntityTable<EnvioGuardado, "id">;
  compromissos!: EntityTable<CompromissoGuardado, "id">;
  configuracoes!: EntityTable<Configuracao, "chave">;
  crms!: EntityTable<RegistroCrmGuardado, "id">;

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
    this.version(2).stores({
      vendas: "++id, &chave, nome, data, clienteId, importacaoId, manual",
      pendencias: "nome",
    });
    this.version(3).stores({
      envios: "++id, clienteId, modeloId",
      compromissos: "++id, data",
    });
    this.version(4).stores({
      crms: "++id",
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

/** Último contato registrado de cada cliente. */
export async function ultimosContatos(): Promise<Map<number, Contato>> {
  const guardados = await db.contatos.toArray();
  const abertos = await Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Contato>(g.x)), id: g.id })));
  const mapa = new Map<number, Contato>();
  for (const c of abertos) {
    const atual = mapa.get(c.clienteId);
    if (!atual || (c.id ?? 0) > (atual.id ?? 0)) mapa.set(c.clienteId, c);
  }
  return mapa;
}

export async function adicionarContato(c: Omit<Contato, "id">) {
  await db.contatos.add({ clienteId: c.clienteId, x: await cifrar(c) });
}

/* ---------- Vendas ---------- */

export async function listarVendasCliente(clienteId: number): Promise<Venda[]> {
  const abertas = await abrirVendas(await db.vendas.where("clienteId").equals(clienteId).toArray());
  return abertas.sort((a, b) => b.data.localeCompare(a.data));
}

async function guardarVenda(v: Omit<Venda, "id">, chaveDigital?: string): Promise<VendaGuardada> {
  return {
    chave: chaveDigital ?? (await digital(v.chave)),
    nome: await digitalNome(v.nomeRelatorio),
    data: v.data,
    clienteId: v.clienteId,
    importacaoId: v.importacaoId,
    manual: v.manual,
    x: await cifrar(v),
  };
}

async function abrirVendas(guardadas: VendaGuardada[]): Promise<Venda[]> {
  return Promise.all(
    guardadas.map(async (g) => ({ ...(await decifrar<Venda>(g.x)), id: g.id, clienteId: g.clienteId })),
  );
}

/**
 * Clientes + vendas ligadas a clientes, lendo tudo do banco primeiro
 * (assim as telas que usam isso se atualizam sozinhas quando algo muda).
 * `filtro` escolhe de quais clientes abrir as vendas.
 */
export async function carregarClientesComVendas(
  filtro: (c: Cliente) => boolean,
): Promise<{ clientes: Cliente[]; vendasPorCliente: Map<number, Venda[]> }> {
  const [brutosClientes, brutasVendas] = await Promise.all([
    db.clientes.toArray(),
    db.vendas.where("clienteId").above(0).toArray(),
  ]);
  const clientes = await Promise.all(
    brutosClientes.map(async (g) => ({ ...(await decifrar<Cliente>(g.x)), id: g.id })),
  );
  const escolhidos = new Set(clientes.filter(filtro).map((c) => c.id!));
  const vendas = await abrirVendas(brutasVendas.filter((v) => v.clienteId !== null && escolhidos.has(v.clienteId)));
  const vendasPorCliente = new Map<number, Venda[]>();
  for (const v of vendas) {
    const lista = vendasPorCliente.get(v.clienteId!) ?? [];
    lista.push(v);
    vendasPorCliente.set(v.clienteId!, lista);
  }
  return { clientes, vendasPorCliente };
}

export async function adicionarVenda(v: Omit<Venda, "id">): Promise<number> {
  return (await db.vendas.add(await guardarVenda(v))) as number;
}

/** Grava as linhas novas de um relatório (as chaves digitais já foram calculadas). */
/**
 * Completa o SKU de vendas já gravadas que ainda não tinham (importadas antes desta versão).
 * Recebe: impressão digital da linha → SKU.
 */
export async function completarSkus(skuPorChave: Map<string, string>): Promise<number> {
  if (skuPorChave.size === 0) return 0;
  const guardadas = await db.vendas.where("chave").anyOf([...skuPorChave.keys()]).toArray();
  const atualizar: VendaGuardada[] = [];
  for (const g of guardadas) {
    const v = await decifrar<Venda>(g.x);
    const sku = skuPorChave.get(g.chave);
    if (v.sku || !sku) continue;
    atualizar.push({ ...g, x: await cifrar({ ...v, sku }) });
  }
  if (atualizar.length) await db.vendas.bulkPut(atualizar);
  return atualizar.length;
}

export async function gravarVendas(
  lista: { venda: Omit<Venda, "id">; chaveDigital: string }[],
  aoProgredir?: (feitas: number) => void,
) {
  const LOTE = 500;
  for (let i = 0; i < lista.length; i += LOTE) {
    const lote = await Promise.all(lista.slice(i, i + LOTE).map((l) => guardarVenda(l.venda, l.chaveDigital)));
    await db.vendas.bulkAdd(lote);
    aoProgredir?.(Math.min(lista.length, i + LOTE));
  }
}

/** Impressões digitais de todas as linhas já importadas. */
export async function chavesImportadas(): Promise<Set<string>> {
  return new Set((await db.vendas.orderBy("chave").keys()) as string[]);
}

export async function listarVendasPeriodo(inicio: DataISO, fim: DataISO): Promise<Venda[]> {
  return abrirVendas(await db.vendas.where("data").between(inicio, fim, true, true).toArray());
}

export async function listarTodasVendas(): Promise<Venda[]> {
  return abrirVendas(await db.vendas.toArray());
}

export async function listarVendasManuais(): Promise<Venda[]> {
  return abrirVendas(await db.vendas.where("manual").equals(1).toArray());
}

export async function excluirVenda(id: number) {
  await db.vendas.delete(id);
}

/** Liga ao cliente todas as vendas que vieram com esse nome no relatório. */
export async function atribuirVendasDoNome(nomeRelatorio: string, clienteId: number) {
  await db.vendas.where("nome").equals(await digitalNome(nomeRelatorio)).modify({ clienteId });
}

/* ---------- Vínculos (nome do relatório → cliente) ---------- */

export async function digitalNome(nomeRelatorio: string): Promise<string> {
  return digital(`nome:${normalizar(nomeRelatorio)}`);
}

export async function vincularNome(nomeRelatorio: string, clienteId: number) {
  await db.vinculos.put({ nome: await digitalNome(nomeRelatorio), clienteId });
}

export async function mapaVinculos(): Promise<Map<string, number>> {
  const todos = await db.vinculos.toArray();
  return new Map(todos.map((v) => [v.nome, v.clienteId]));
}

/* ---------- Pendências (nomes do relatório sem cliente) ---------- */

export async function listarPendencias(): Promise<Pendencia[]> {
  const guardadas = await db.pendencias.toArray();
  const abertas = await Promise.all(guardadas.map((g) => decifrar<Pendencia>(g.x)));
  return abertas.sort((a, b) => b.total - a.total);
}

export async function contarPendencias(): Promise<number> {
  return db.pendencias.count();
}

/** Soma os dados novos a uma pendência (ou cria). */
export async function somarPendencias(novas: Pendencia[]) {
  const guardadas = await Promise.all(
    novas.map(async (p) => {
      const nome = await digitalNome(p.nomeRelatorio);
      const atual = await db.pendencias.get(nome);
      const antes = atual ? await decifrar<Pendencia>(atual.x) : null;
      const junta: Pendencia = antes
        ? {
            ...antes,
            linhas: antes.linhas + p.linhas,
            total: antes.total + p.total,
            ultimaCompra: p.ultimaCompra > antes.ultimaCompra ? p.ultimaCompra : antes.ultimaCompra,
          }
        : p;
      return { nome, x: await cifrar(junta) };
    }),
  );
  await db.pendencias.bulkPut(guardadas);
}

export async function removerPendencia(nomeRelatorio: string) {
  await db.pendencias.delete(await digitalNome(nomeRelatorio));
}

/* ---------- Importações ---------- */

export async function adicionarImportacao(i: Omit<Importacao, "id">): Promise<number> {
  return (await db.importacoes.add({ x: await cifrar(i) })) as number;
}

export async function atualizarImportacao(id: number, i: Omit<Importacao, "id">) {
  await db.importacoes.put({ id, x: await cifrar(i) });
}

export async function listarImportacoes(): Promise<Importacao[]> {
  const guardadas = await db.importacoes.toArray();
  const abertas = await Promise.all(guardadas.map(async (g) => ({ ...(await decifrar<Importacao>(g.x)), id: g.id })));
  return abertas.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
}

/* ---------- Metas ---------- */

export async function obterMeta(ciclo: string): Promise<number | null> {
  const g = await db.metas.get(ciclo);
  return g ? (await decifrar<Meta>(g.x)).valor : null;
}

export async function salvarMeta(ciclo: string, valor: number) {
  await db.metas.put({ ciclo, x: await cifrar({ ciclo, valor }) });
}

export async function listarMetas(): Promise<Meta[]> {
  const guardadas = await db.metas.toArray();
  return Promise.all(guardadas.map((g) => decifrar<Meta>(g.x)));
}

/* ---------- Mensagens enviadas ---------- */

export async function registrarEnvio(e: Omit<Envio, "id">) {
  await db.envios.add({ clienteId: e.clienteId, modeloId: e.modeloId, x: await cifrar(e) });
}

export async function listarEnvios(modeloId?: string): Promise<Envio[]> {
  const guardados = modeloId
    ? await db.envios.where("modeloId").equals(modeloId).toArray()
    : await db.envios.toArray();
  const abertos = await Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Envio>(g.x)), id: g.id })));
  return abertos.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
}

export async function enviosDoCliente(clienteId: number): Promise<Envio[]> {
  const guardados = await db.envios.where("clienteId").equals(clienteId).toArray();
  return Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Envio>(g.x)), id: g.id })));
}

/* ---------- Agenda ---------- */

async function abrirCompromissos(guardados: CompromissoGuardado[]): Promise<Compromisso[]> {
  const abertos = await Promise.all(guardados.map(async (g) => ({ ...(await decifrar<Compromisso>(g.x)), id: g.id })));
  return abertos.sort((a, b) => (a.data + (a.hora || "00:00")).localeCompare(b.data + (b.hora || "00:00")));
}

export async function listarCompromissos(inicio: DataISO, fim: DataISO): Promise<Compromisso[]> {
  return abrirCompromissos(await db.compromissos.where("data").between(inicio, fim, true, true).toArray());
}

export async function salvarCompromisso(c: Compromisso): Promise<number> {
  const { id, ...resto } = c;
  const guardado = { data: c.data, x: await cifrar(resto) };
  if (id) {
    await db.compromissos.put({ id, ...guardado });
    return id;
  }
  return (await db.compromissos.add(guardado)) as number;
}

export async function excluirCompromisso(id: number) {
  await db.compromissos.delete(id);
}

/* ---------- Registro CRM ---------- */

export async function listarCrms(): Promise<RegistroCrm[]> {
  const guardados = await db.crms.toArray();
  return Promise.all(guardados.map(async (g) => ({ ...(await decifrar<RegistroCrm>(g.x)), id: g.id })));
}

export async function salvarCrm(r: RegistroCrm): Promise<number> {
  const { id, ...resto } = r;
  const x = await cifrar(resto);
  if (id) {
    await db.crms.put({ id, x });
    return id;
  }
  return (await db.crms.add({ x })) as number;
}

export async function excluirCrm(id: number) {
  await db.crms.delete(id);
}

/* ---------- Excluir cliente ---------- */

/**
 * Exclui o cliente de vez, com os contatos e mensagens registrados para ele.
 * As vendas dele continuam valendo na meta (o relatório é sempre o certo), mas ficam
 * "sem cliente"; o vínculo do nome do relatório é desfeito. Compromissos da agenda
 * continuam, só sem o cliente ligado.
 */
export async function excluirCliente(id: number) {
  // Compromissos guardam o cliente dentro da parte criptografada: abre, desliga e grava de novo.
  const compromissos = await abrirCompromissos(await db.compromissos.toArray());
  const desligar = compromissos.filter((c) => c.clienteId === id);
  const regravados = await Promise.all(
    desligar.map(async ({ id: cid, ...resto }) => ({ id: cid, data: resto.data, x: await cifrar({ ...resto, clienteId: null }) })),
  );
  // Registros CRM continuam (com o nome digitado), só sem o cliente ligado.
  const crmsRegravados = await Promise.all(
    (await listarCrms())
      .filter((r) => r.clienteId === id)
      .map(async ({ id: rid, ...resto }) => ({ id: rid, x: await cifrar({ ...resto, clienteId: null }) })),
  );
  await db.transaction("rw", [db.clientes, db.contatos, db.envios, db.vendas, db.vinculos, db.compromissos, db.crms], async () => {
    if (crmsRegravados.length) await db.crms.bulkPut(crmsRegravados);
    await db.clientes.delete(id);
    await db.contatos.where("clienteId").equals(id).delete();
    await db.envios.where("clienteId").equals(id).delete();
    await db.vinculos.where("clienteId").equals(id).delete();
    await db.vendas.where("clienteId").equals(id).modify({ clienteId: null });
    if (regravados.length) await db.compromissos.bulkPut(regravados);
  });
}

/* ---------- Excluir relatório importado ---------- */

export interface ResultadoExclusaoRelatorio {
  vendasRemovidas: number;
  clientesRecalculados: number;
}

/**
 * Exclui um relatório importado: as vendas dele saem (meta, histórico e dashboard),
 * a última compra dos clientes afetados é recalculada com as vendas que sobraram e a
 * lista de "nomes sem cliente" é refeita. Depois dá para importar o arquivo de novo.
 * O registro de 90 dias que uma compra renovou não volta atrás.
 */
export async function excluirImportacao(importacaoId: number): Promise<ResultadoExclusaoRelatorio> {
  const doRelatorio = await abrirVendas(await db.vendas.where("importacaoId").equals(importacaoId).toArray());
  // Datas de compra que somem, por cliente.
  const datasRemovidas = new Map<number, Set<DataISO>>();
  // Nomes "sem cliente" que estavam neste relatório (só esses são refeitos).
  const nomesSemCliente = new Set(doRelatorio.filter((v) => v.clienteId === null).map((v) => v.nomeRelatorio));
  for (const v of doRelatorio) {
    if (v.clienteId === null) continue;
    const s = datasRemovidas.get(v.clienteId) ?? new Set<DataISO>();
    s.add(v.data);
    datasRemovidas.set(v.clienteId, s);
  }

  await db.transaction("rw", db.vendas, db.importacoes, async () => {
    await db.vendas.where("importacaoId").equals(importacaoId).delete();
    await db.importacoes.delete(importacaoId);
  });

  // Recalcula a última compra de quem perdeu a compra mais recente.
  let clientesRecalculados = 0;
  for (const [clienteId, datas] of datasRemovidas) {
    const c = await obterCliente(clienteId);
    if (!c?.ultimaCompra || !datas.has(c.ultimaCompra)) continue;
    const restantes = await listarVendasCliente(clienteId); // mais recente primeiro
    const nova = restantes[0]?.data ?? null;
    if (nova !== c.ultimaCompra) {
      await atualizarCliente(clienteId, { ultimaCompra: nova });
      clientesRecalculados++;
    }
  }

  await refazerPendencias(nomesSemCliente);
  return { vendasRemovidas: doRelatorio.length, clientesRecalculados };
}

/**
 * Refaz as pendências ("nomes sem cliente") destes nomes, com as vendas sem cliente que sobraram.
 * Nome que não tem mais venda sai da lista.
 */
export async function refazerPendencias(nomes: Set<string>) {
  if (nomes.size === 0) return;
  // Impressão digital de cada nome → nome (uma consulta só para todos).
  const digitais = new Map<string, string>();
  for (const n of nomes) digitais.set(await digitalNome(n), n);
  const restantes = (await abrirVendas(await db.vendas.where("nome").anyOf([...digitais.keys()]).toArray())).filter(
    (v) => v.clienteId === null && !v.manual,
  );
  const porDigital = new Map<string, Venda[]>();
  for (const v of restantes) {
    const d = await digitalNome(v.nomeRelatorio);
    porDigital.set(d, [...(porDigital.get(d) ?? []), v]);
  }
  const apagar = [...digitais.keys()].filter((d) => !porDigital.has(d));
  const gravar = await Promise.all(
    [...porDigital.entries()].map(async ([nome, vendas]) => {
      const maisRecente = vendas.reduce((a, b) => (b.data > a.data ? b : a));
      const p: Pendencia = {
        nomeRelatorio: maisRecente.nomeRelatorio,
        cidade: maisRecente.cidade,
        uf: maisRecente.uf,
        linhas: vendas.length,
        total: vendas.reduce((t, v) => t + v.total, 0),
        ultimaCompra: maisRecente.data,
      };
      return { nome, x: await cifrar(p) };
    }),
  );
  await db.transaction("rw", db.pendencias, async () => {
    if (apagar.length) await db.pendencias.bulkDelete(apagar);
    if (gravar.length) await db.pendencias.bulkPut(gravar);
  });
}

/* ---------- Apagar compras registradas à mão ---------- */

/**
 * Apaga compras registradas à mão (ex.: valor digitado errado). Elas saem da meta, e a
 * última compra dos clientes é recalculada com as vendas que sobraram.
 */
export async function apagarComprasManuais(ids: number[]): Promise<number> {
  const guardadas = (await db.vendas.bulkGet(ids)).filter((g): g is VendaGuardada & { id: number } => !!g && g.manual === 1);
  const abertas = await abrirVendas(guardadas);
  await db.vendas.bulkDelete(guardadas.map((g) => g.id));
  const clientes = new Set(abertas.map((v) => v.clienteId).filter((id): id is number => id !== null));
  for (const clienteId of clientes) {
    const c = await obterCliente(clienteId);
    if (!c) continue;
    const restantes = await listarVendasCliente(clienteId); // mais recente primeiro
    const nova = restantes[0]?.data ?? null;
    // Só mexe se a última compra registrada era de uma compra que foi apagada.
    if (c.ultimaCompra && abertas.some((v) => v.clienteId === clienteId && v.data === c.ultimaCompra) && nova !== c.ultimaCompra) {
      await atualizarCliente(clienteId, { ultimaCompra: nova });
    }
  }
  return guardadas.length;
}

/**
 * Corrige uma compra registrada à mão (valor, data, categoria, descrição).
 * Se a data mudar, a última compra do cliente é ajustada.
 */
export async function editarCompraManual(
  id: number,
  mudancas: Pick<Venda, "data" | "total" | "tipo" | "descricao">,
): Promise<void> {
  const g = await db.vendas.get(id);
  if (!g || g.manual !== 1) throw new Error("Compra não encontrada.");
  const antes = await decifrar<Venda>(g.x);
  const depois: Venda = { ...antes, ...mudancas, clienteId: g.clienteId };
  await db.vendas.put({ ...g, data: depois.data, x: await cifrar(depois) });

  if (g.clienteId !== null && antes.data !== depois.data) {
    const c = await obterCliente(g.clienteId);
    if (c) {
      const restantes = await listarVendasCliente(g.clienteId); // mais recente primeiro
      const maisRecente = restantes[0]?.data ?? null;
      // A última compra acompanha a venda mais recente, se ela vinha desta compra ou ficou para trás.
      if (maisRecente && (!c.ultimaCompra || c.ultimaCompra === antes.data || maisRecente > c.ultimaCompra)) {
        if (maisRecente !== c.ultimaCompra) await atualizarCliente(g.clienteId, { ultimaCompra: maisRecente });
      }
    }
  }
}
