import { useLiveQuery } from "dexie-react-hooks";
import { listarClientes, listarCrms, type DataISO, type RegistroCrm } from "../db/db";
import { diasEntre, hoje, somarDias } from "./datas";

/** O CRM vale 90 dias; no dia 91 o cliente fica livre para outro consultor. */
export const VALIDADE_CRM = 90;
/** A partir deste dia (contado desde o registro) o app avisa todo dia. */
export const AVISO_CRM_A_PARTIR = 80;

export type EstadoCrm = "ok" | "vencendo" | "vencido";

export interface InfoCrm {
  r: RegistroCrm;
  id: number;
  /** Nome atual: o do cliente da carteira (se ligado) ou o digitado. */
  nome: string;
  vence: DataISO;
  /** Dias desde o registro (dia 0 = o próprio dia do registro). */
  dia: number;
  /** Dias até o vencimento (0 = vence hoje; negativo = já venceu). */
  faltam: number;
  estado: EstadoCrm;
}

export function vencimentoCrm(data: DataISO): DataISO {
  return somarDias(data, VALIDADE_CRM);
}

export function montarInfoCrm(r: RegistroCrm, nomes: Map<number, string>, dia = hoje()): InfoCrm {
  const vence = vencimentoCrm(r.data);
  const passados = diasEntre(r.data, dia);
  const faltam = diasEntre(dia, vence);
  return {
    r,
    id: r.id!,
    nome: (r.clienteId !== null && nomes.get(r.clienteId)) || r.empresa,
    vence,
    dia: passados,
    faltam,
    estado: faltam < 0 ? "vencido" : passados >= AVISO_CRM_A_PARTIR ? "vencendo" : "ok",
  };
}

/** Mais urgente primeiro: vencidos, depois o que vence antes. */
export function ordenarCrms(lista: InfoCrm[]): InfoCrm[] {
  return [...lista].sort((a, b) => a.faltam - b.faltam || a.nome.localeCompare(b.nome));
}

export async function carregarCrms(dia = hoje()): Promise<InfoCrm[]> {
  const [crms, clientes] = await Promise.all([listarCrms(), listarClientes()]);
  const nomes = new Map(clientes.map((c) => [c.id!, c.empresa]));
  return ordenarCrms(crms.map((r) => montarInfoCrm(r, nomes, dia)));
}

/** Registros CRM com vencimento calculado, sempre atualizados. */
export function useCrms(): InfoCrm[] | undefined {
  return useLiveQuery(() => carregarCrms());
}

export function textoFaltam(i: InfoCrm): string {
  if (i.faltam < 0) return `Venceu há ${-i.faltam} ${i.faltam === -1 ? "dia" : "dias"}`;
  if (i.faltam === 0) return "Vence hoje";
  if (i.faltam === 1) return "Vence amanhã";
  return `Faltam ${i.faltam} dias`;
}
