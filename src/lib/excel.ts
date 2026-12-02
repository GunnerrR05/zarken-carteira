import * as XLSX from "xlsx";
import type { DataISO } from "../db/db";
import { paraISO } from "./datas";

export type Linha = Record<string, unknown>;

export async function lerPlanilha(arquivo: File): Promise<XLSX.WorkBook> {
  const dados = await arquivo.arrayBuffer();
  return XLSX.read(dados, { type: "array", cellDates: false, dense: true });
}

/** Linhas da aba como objetos, usando a primeira linha como cabeçalho. */
export function linhasDaAba(livro: XLSX.WorkBook, nomeAba: string): Linha[] {
  const aba = livro.Sheets[nomeAba];
  if (!aba) return [];
  return XLSX.utils.sheet_to_json<Linha>(aba, { defval: null, raw: true });
}

/** Converte o número de data do Excel (ou um texto dd/mm/aaaa) para AAAA-MM-DD. */
export function dataExcel(valor: unknown): DataISO | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") {
    const p = XLSX.SSF.parse_date_code(valor);
    if (!p) return null;
    return paraISO(new Date(p.y, p.m - 1, p.d));
  }
  if (valor instanceof Date) return paraISO(valor);
  const t = String(valor).trim();
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return paraISO(new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return null;
}

export function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  const t = String(valor).trim();
  return t === "—" || t === "#N/A" ? "" : t;
}

export function numero(valor: unknown): number {
  if (typeof valor === "number") return valor;
  const n = Number(String(valor ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** Gera e baixa um .xlsx a partir de linhas simples. */
export function exportarExcel(nomeArquivo: string, nomeAba: string, linhas: Record<string, unknown>[]) {
  const livro = XLSX.utils.book_new();
  // Datas (Date) viram datas de verdade no Excel, mostradas como dd/mm/aaaa.
  const aba = XLSX.utils.json_to_sheet(linhas, { dateNF: "dd/mm/yyyy" });
  const tamanho = (v: unknown) => (v instanceof Date ? 10 : String(v ?? "").length);
  const larguras = Object.keys(linhas[0] ?? {}).map((k) => ({
    wch: Math.min(50, Math.max(k.length, ...linhas.map((l) => tamanho(l[k]))) + 2),
  }));
  aba["!cols"] = larguras;
  XLSX.utils.book_append_sheet(livro, aba, nomeAba.slice(0, 31));
  XLSX.writeFile(livro, nomeArquivo);
}
