import { enviosDoCliente, lerConfig, listarVendasCliente, registrarEnvio, salvarConfig, type Cliente } from "../db/db";
import type { ClienteInfo } from "./carteira";
import { diasEntre, hoje, horaAgora, nomeMes, somarDias } from "./datas";
import { preencherMensagem } from "./mensagens";
import type { InfoSuprimento } from "./suprimentos";
import { normalizar } from "./texto";

/**
 * Modelos de mensagem. Não têm dados de clientes, então ficam nas configurações.
 * O sistema escolhe o modelo pela situação do cliente e alterna entre as versões.
 */

export type TipoModelo = "campanha_mes" | "campanha_equip" | "suprimentos" | "reativacao" | "cadastro" | "posvenda" | "livre";

export interface Campanha {
  titulo: string; // "Dezembro/2026"
  validaAte: string; // AAAA-MM-DD
  tipo: string; // Suprimentos, Equipamento, Outro
  publico: string; // Todos, Ativos, Inativos, VIP, Interesse em equipamento, ou um segmento
  texto: string; // vira {campanha_do_mes}
}

export interface Modelo {
  id: string;
  tipo: TipoModelo;
  nome: string;
  quando: string; // texto que explica quando o modelo é usado
  versoes: string[];
  /** Só nos modelos de campanha: uma campanha por mês ("2026-12"). */
  campanhas?: Record<string, Campanha>;
}

export const PUBLICOS = ["Todos", "Ativos", "Inativos", "Prospects", "VIP", "Interesse em equipamento", "COMUNICAÇÃO VISUAL", "SUBLIMAÇÃO", "DTG", "DTF", "UV"];
export const TIPOS_CAMPANHA = ["Suprimentos", "Equipamento", "Outro"];

export const CAMPOS = [
  { campo: "{nome}", explica: 'nome do cliente (se vazio: só "Bom dia!")' },
  { campo: "{empresa}", explica: "empresa" },
  { campo: "{equipamento}", explica: "equipamento" },
  { campo: "{saudacao}", explica: "bom dia / boa tarde / boa noite" },
  { campo: "{ultimo_suprimento}", explica: "último item que comprou" },
  { campo: "{campanha_do_mes}", explica: "texto da campanha do mês" },
];

const PADRAO: Modelo[] = [
  {
    id: "campanha_mes",
    tipo: "campanha_mes",
    nome: "Campanha do mês",
    quando: "Clientes do público da campanha, enquanto ela vale",
    versoes: ["{saudacao}, {nome}! Tudo certo por aí? Esse mês tô com {campanha_do_mes}. Se quiser te mando os valores 😊"],
    campanhas: {},
  },
  {
    id: "campanha_equip",
    tipo: "campanha_equip",
    nome: "Campanha de equipamento",
    quando: "Público da campanha (ex.: interesse em equipamento)",
    versoes: ["{saudacao}, {nome}! Tudo bem? Tô com {campanha_do_mes}. Quer que eu te mande os detalhes?"],
    campanhas: {},
  },
  {
    id: "suprimentos",
    tipo: "suprimentos",
    nome: "Suprimentos",
    quando: "Ativo com oferta vencendo",
    versoes: [
      "{saudacao}, {nome}! Tudo certo por aí? Passando pra saber da tinta da {equipamento}, já tá na hora de repor? Esse mês tô com {campanha_do_mes}, se quiser te mando os valores 😊",
    ],
  },
  {
    id: "reativacao",
    tipo: "reativacao",
    nome: "Reativação",
    quando: "Inativo que já comprou",
    versoes: [
      "{saudacao}, {nome}! Tudo bem? Faz um tempo que a gente não conversa, como estão as coisas por aí na {empresa}? Se precisar de algo, estou à disposição 😊",
    ],
  },
  {
    id: "cadastro",
    tipo: "cadastro",
    nome: "Atualizar cadastro",
    quando: "Sem compra no relatório",
    versoes: ["{saudacao}, {nome}! Tudo bem? Estou atualizando meu cadastro: vocês ainda trabalham com a {equipamento}?"],
  },
  {
    id: "posvenda",
    tipo: "posvenda",
    nome: "Pós-venda",
    quando: "7 dias depois da compra",
    versoes: ["{saudacao}, {nome}! Tudo certo com o {ultimo_suprimento}? Qualquer coisa estou por aqui 😊"],
  },
];

export async function lerModelos(): Promise<Modelo[]> {
  const salvos = await lerConfig<Modelo[] | null>("modelosMensagem", null);
  if (salvos) return salvos;
  // Primeira vez: aproveita o texto de reativação que ela já tinha salvo.
  const antigo = await lerConfig<string | null>("mensagemReativacao", null);
  return PADRAO.map((m) => (m.id === "reativacao" && antigo ? { ...m, versoes: [antigo] } : m));
}

export async function salvarModelos(modelos: Modelo[]) {
  await salvarConfig("modelosMensagem", modelos);
}

/** Mês da campanha: o mês do calendário ("2026-12"). */
export function mesAtual(dia = hoje()): string {
  return dia.slice(0, 7);
}

export function nomeDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${nomeMes(m)}/${a}`;
}

export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

export function campanhaVigente(m: Modelo, dia = hoje()): Campanha | null {
  const c = m.campanhas?.[mesAtual(dia)];
  return c && c.texto.trim() && (!c.validaAte || c.validaAte >= dia) ? c : null;
}

export function noPublico(publico: string, i: ClienteInfo): boolean {
  switch (publico) {
    case "Todos":
      return true;
    case "Ativos":
      return i.situacao === "ATIVO";
    case "Inativos":
      return i.situacao === "INATIVO";
    case "Prospects":
      return i.situacao === "PROSPECT";
    case "VIP":
      return i.c.vip;
    case "Interesse em equipamento":
      return i.c.interesseEquipamento;
    default:
      return normalizar(i.c.segmento) === normalizar(publico);
  }
}

/** Escolhe o modelo pela situação do cliente. */
export function escolherModelo(
  modelos: Modelo[],
  i: ClienteInfo,
  suprimento: InfoSuprimento | undefined,
  jaRecebeuPosVenda: boolean,
  dia = hoje(),
): Modelo {
  const por = (tipo: TipoModelo) => modelos.find((m) => m.tipo === tipo);
  const compra = i.c.ultimaCompra;
  const diasDaCompra = compra ? diasEntre(compra, dia) : null;
  const opcoes: (Modelo | undefined)[] = [];
  if (diasDaCompra !== null && diasDaCompra >= 7 && diasDaCompra <= 14 && !jaRecebeuPosVenda) opcoes.push(por("posvenda"));
  if (i.situacao === "ATIVO" && suprimento && suprimento.estado !== "futura") opcoes.push(por("suprimentos"));
  if (i.situacao === "INATIVO") opcoes.push(por(i.ultimaCompra ? "reativacao" : "cadastro"));
  for (const tipo of ["campanha_equip", "campanha_mes"] as TipoModelo[]) {
    const m = por(tipo);
    const c = m && campanhaVigente(m, dia);
    if (m && c && noPublico(c.publico, i)) opcoes.push(m);
  }
  opcoes.push(por("campanha_mes"), modelos[0]);
  return opcoes.find((m): m is Modelo => !!m)!;
}

/** Próxima versão do modelo (alterna para a mensagem não sair sempre igual). */
export async function proximaVersao(m: Modelo): Promise<number> {
  const atual = await lerConfig<number>(`versao:${m.id}`, 0);
  return atual % Math.max(1, m.versoes.length);
}

export async function textoDoModelo(m: Modelo, versao: number, c: Cliente, modelos: Modelo[], dia = hoje()): Promise<string> {
  const vendas = c.id ? await listarVendasCliente(c.id) : [];
  const ultimo = vendas.find((v) => !v.manual) ?? vendas[0];
  // {campanha_do_mes} usa a campanha deste modelo, ou a do "Campanha do mês".
  const doMes = modelos.find((x) => x.tipo === "campanha_mes");
  const campanha = campanhaVigente(m, dia) ?? (doMes ? campanhaVigente(doMes, dia) : null);
  // Campo sem valor fica visível ({campanha_do_mes}) para ela perceber antes de copiar.
  const extras: Record<string, string> = {};
  if (ultimo) extras.ultimo_suprimento = (ultimo.codItem || ultimo.descricao).toLowerCase();
  if (campanha) extras.campanha_do_mes = campanha.texto;
  return preencherMensagem(m.versoes[versao] ?? m.versoes[0] ?? "", c, extras);
}

/** Marca que a mensagem foi copiada para o cliente e avança a versão. */
export async function registrarMensagem(m: Modelo, versao: number, c: Cliente) {
  await registrarEnvio({
    clienteId: c.id!,
    modeloId: m.id,
    modeloNome: m.nome,
    versao: versao + 1,
    data: hoje(),
    hora: horaAgora(),
  });
  await salvarConfig(`versao:${m.id}`, versao + 1);
}

export async function recebeuPosVenda(c: Cliente): Promise<boolean> {
  if (!c.id || !c.ultimaCompra) return false;
  const envios = await enviosDoCliente(c.id);
  return envios.some((e) => e.modeloId === "posvenda" && e.data >= c.ultimaCompra!);
}

export function novoModeloLivre(): Modelo {
  return { id: `livre-${Date.now()}`, tipo: "livre", nome: "Novo modelo", quando: "Escolhido à mão", versoes: [""] };
}

export function validadePadrao(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return somarDias(`${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`, -1);
}
