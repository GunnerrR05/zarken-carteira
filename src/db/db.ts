import Dexie, { type EntityTable } from "dexie";

/** Datas são guardadas como texto "AAAA-MM-DD". */
export type DataISO = string;

export const SEGMENTOS = ["COMUNICAÇÃO VISUAL", "SUBLIMAÇÃO", "DTG", "DTF", "UV", "OUTROS"] as const;

export const CATEGORIAS_DASHBOARD = ["TINTA", "PAPEL", "CONSUMÍVEIS", "PEÇA"] as const;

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

export type TipoContato = "WhatsApp" | "Ligação" | "Visita" | "E-mail";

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

/** Nome do relatório → cliente da carteira (a Anna vincula uma vez). */
export interface Vinculo {
  nomeRelatorio: string; // normalizado
  clienteId: number;
}

export interface Meta {
  ciclo: string; // "2026-12" = 24/11/2026 a 23/12/2026
  valor: number;
}

export interface Configuracao {
  chave: string;
  valor: unknown;
}

class BancoCarteira extends Dexie {
  clientes!: EntityTable<Cliente, "id">;
  contatos!: EntityTable<Contato, "id">;
  vendas!: EntityTable<Venda, "id">;
  importacoes!: EntityTable<Importacao, "id">;
  vinculos!: EntityTable<Vinculo, "nomeRelatorio">;
  metas!: EntityTable<Meta, "ciclo">;
  configuracoes!: EntityTable<Configuracao, "chave">;

  constructor() {
    super("zarken-carteira");
    this.version(1).stores({
      clientes: "++id, empresa, cnpjCpf, telefone, grupo, uf, arquivado, proximoContato",
      contatos: "++id, clienteId, data",
      vendas: "++id, &chave, clienteId, nomeRelatorio, data, importacaoId, manual",
      importacoes: "++id, importadoEm",
      vinculos: "nomeRelatorio, clienteId",
      metas: "ciclo",
      configuracoes: "chave",
    });
  }
}

export const db = new BancoCarteira();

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
