import type { DataISO } from "../db/db";

const doisDigitos = (n: number) => String(n).padStart(2, "0");

export function paraISO(d: Date): DataISO {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

export function deISO(iso: DataISO): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export function hoje(): DataISO {
  return paraISO(new Date());
}

export function somarDias(iso: DataISO, dias: number): DataISO {
  const d = deISO(iso);
  d.setDate(d.getDate() + dias);
  return paraISO(d);
}

/** Dias de `de` até `ate` (positivo se `ate` for depois). */
export function diasEntre(de: DataISO, ate: DataISO): number {
  return Math.round((deISO(ate).getTime() - deISO(de).getTime()) / 86_400_000);
}

/** "01/12/2026" */
export function formatarData(iso: DataISO | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** "01/12" */
export function formatarDiaMes(iso: DataISO): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Aceita "01/12/2026", "1/12/26" ou "2026-12-01". */
export function lerDataDigitada(texto: string): DataISO | null {
  const t = texto.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  let ano = Number(m[3]);
  if (ano < 100) ano += 2000;
  const d = new Date(ano, mes - 1, dia);
  if (d.getDate() !== dia || d.getMonth() !== mes - 1) return null;
  return paraISO(d);
}

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function nomeDiaSemana(iso: DataISO): string {
  return DIAS_SEMANA[deISO(iso).getDay()];
}

export function nomeMes(mes1a12: number): string {
  return MESES[mes1a12 - 1];
}

export function agoraTexto(): string {
  const d = new Date();
  return `${paraISO(d)} ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

export function horaAgora(): string {
  const d = new Date();
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}
