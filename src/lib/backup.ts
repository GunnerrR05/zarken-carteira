import { db, lerConfig, salvarConfig } from "../db/db";
import { agoraTexto } from "./datas";

/**
 * Backup = cópia de tudo o que está guardado, do jeito que está guardado.
 * Como os dados já ficam criptografados, o arquivo de backup também fica:
 * só abre com a senha (ou o código de recuperação) da época do backup.
 */

const TABELAS = [
  "clientes",
  "contatos",
  "vendas",
  "importacoes",
  "vinculos",
  "metas",
  "pendencias",
  "envios",
  "compromissos",
  "crms",
  "configuracoes",
] as const;

/** Configurações que são deste computador e não vão no backup. */
const SO_DESTE_PC = new Set(["pastaNuvem", "ultimoBackupNuvem", "tentativasErradas", "avisoCrmDia"]);

const EXTENSAO = ".zkc";
const MANTER_NA_NUVEM = 90;

interface ArquivoBackup {
  app: "zarken-carteira";
  formato: 1;
  criadoEm: string;
  tabelas: Record<string, unknown[]>;
}

/* ---------- Conversão de binários (para caber em JSON) ---------- */

function paraBase64(bytes: Uint8Array): string {
  let texto = "";
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(texto);
}

function empacotar(valor: unknown): unknown {
  if (valor instanceof Uint8Array) return { $u8: paraBase64(valor) };
  if (valor instanceof ArrayBuffer) return { $ab: paraBase64(new Uint8Array(valor)) };
  if (Array.isArray(valor)) return valor.map(empacotar);
  if (valor && typeof valor === "object" && !(valor instanceof Date)) {
    // Pastas (FileSystemHandle) não vão no backup.
    if (typeof (valor as { kind?: unknown }).kind === "string" && "name" in (valor as object)) return null;
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, empacotar(v)]));
  }
  return valor;
}

function desempacotar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(desempacotar);
  if (valor && typeof valor === "object") {
    const o = valor as Record<string, unknown>;
    if (typeof o.$u8 === "string") return Uint8Array.from(atob(o.$u8), (c) => c.charCodeAt(0));
    if (typeof o.$ab === "string") return Uint8Array.from(atob(o.$ab), (c) => c.charCodeAt(0)).buffer;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, desempacotar(v)]));
  }
  return valor;
}

/* ---------- Gerar e restaurar ---------- */

export async function gerarBackup(): Promise<Blob> {
  const tabelas: Record<string, unknown[]> = {};
  for (const nome of TABELAS) {
    let linhas = await db.table(nome).toArray();
    if (nome === "configuracoes") linhas = linhas.filter((c: { chave: string }) => !SO_DESTE_PC.has(c.chave));
    tabelas[nome] = linhas.map(empacotar);
  }
  const arquivo: ArquivoBackup = { app: "zarken-carteira", formato: 1, criadoEm: agoraTexto(), tabelas };
  return new Blob([JSON.stringify(arquivo)], { type: "application/json" });
}

export function nomeDoBackup(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `zarken-carteira-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${EXTENSAO}`;
}

export async function lerArquivoBackup(arquivo: Blob): Promise<ArquivoBackup> {
  let dados: ArquivoBackup;
  try {
    dados = JSON.parse(await arquivo.text());
  } catch {
    throw new Error("Este arquivo não é um backup do Zarken Carteira.");
  }
  if (dados?.app !== "zarken-carteira" || !dados.tabelas) throw new Error("Este arquivo não é um backup do Zarken Carteira.");
  return dados;
}

export function resumoBackup(b: ArquivoBackup) {
  return {
    criadoEm: b.criadoEm,
    clientes: b.tabelas.clientes?.length ?? 0,
    vendas: b.tabelas.vendas?.length ?? 0,
    contatos: b.tabelas.contatos?.length ?? 0,
  };
}

/** Troca TODOS os dados pelos do backup. Depois é preciso entrar com a senha do backup. */
export async function restaurarBackup(b: ArquivoBackup) {
  const manter = await db.configuracoes.where("chave").anyOf([...SO_DESTE_PC]).toArray();
  const conteudo = Object.fromEntries(TABELAS.map((t) => [t, (b.tabelas[t] ?? []).map(desempacotar)]));
  await db.transaction("rw", TABELAS.map((t) => db.table(t)), async () => {
    for (const t of TABELAS) {
      await db.table(t).clear();
      if (conteudo[t].length) await db.table(t).bulkAdd(conteudo[t]);
    }
    await db.configuracoes.bulkPut(manter.filter((c) => c.chave !== "tentativasErradas"));
    await db.configuracoes.put({ chave: "tentativasErradas", valor: 0 });
  });
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Pasta do Google Drive (Google Drive para computador) ---------- */

type Pasta = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(o: { mode: "readwrite" }): Promise<PermissionState>;
  values(): AsyncIterable<FileSystemHandle>;
};

export function nuvemSuportada(): boolean {
  return "showDirectoryPicker" in window;
}

export async function pastaNuvem(): Promise<Pasta | null> {
  return lerConfig<Pasta | null>("pastaNuvem", null);
}

/** Ela escolhe a pasta (ex.: G:\Meu Drive\Zarken Carteira). Precisa ser chamado por um clique. */
export async function escolherPastaNuvem(): Promise<Pasta> {
  const pasta = (await (window as unknown as { showDirectoryPicker: (o: object) => Promise<Pasta> }).showDirectoryPicker({
    id: "zarken-backup",
    mode: "readwrite",
  })) as Pasta;
  await salvarConfig("pastaNuvem", pasta);
  return pasta;
}

export type EstadoNuvem = "sem-pasta" | "sem-permissao" | "ok";

export async function estadoNuvem(): Promise<EstadoNuvem> {
  const pasta = await pastaNuvem();
  if (!pasta) return "sem-pasta";
  try {
    return (await pasta.queryPermission({ mode: "readwrite" })) === "granted" ? "ok" : "sem-permissao";
  } catch {
    return "sem-permissao";
  }
}

/** Pede a permissão de novo (precisa de um clique dela). */
export async function reconectarNuvem(): Promise<boolean> {
  const pasta = await pastaNuvem();
  if (!pasta) return false;
  return (await pasta.requestPermission({ mode: "readwrite" })) === "granted";
}

/** Grava um backup na pasta da nuvem e apaga os mais antigos (mantém os 90 últimos). */
export async function backupNaNuvem(): Promise<string> {
  const pasta = await pastaNuvem();
  if (!pasta || (await pasta.queryPermission({ mode: "readwrite" })) !== "granted") {
    throw new Error("A pasta do backup na nuvem não está conectada.");
  }
  const nome = nomeDoBackup();
  const arquivo = await pasta.getFileHandle(nome, { create: true });
  const escrita = await arquivo.createWritable();
  await escrita.write(await gerarBackup());
  await escrita.close();
  await salvarConfig("ultimoBackupNuvem", agoraTexto());

  const nomes = (await listarBackupsNuvem()).map((b) => b.nome);
  for (const antigo of nomes.slice(MANTER_NA_NUVEM)) await pasta.removeEntry(antigo).catch(() => {});
  return nome;
}

export async function listarBackupsNuvem(): Promise<{ nome: string; arquivo: () => Promise<File> }[]> {
  const pasta = await pastaNuvem();
  if (!pasta) return [];
  const lista: { nome: string; arquivo: () => Promise<File> }[] = [];
  for await (const item of pasta.values()) {
    if (item.kind === "file" && item.name.endsWith(EXTENSAO)) {
      const h = item as FileSystemFileHandle;
      lista.push({ nome: h.name, arquivo: () => h.getFile() });
    }
  }
  return lista.sort((a, b) => b.nome.localeCompare(a.nome));
}

/** Backup automático: uma vez por dia e ao fechar/minimizar (se passou um tempo desde o último). */
export async function backupAutomatico(motivo: "abrir" | "fechar"): Promise<void> {
  if ((await estadoNuvem()) !== "ok") return;
  const ultimo = await lerConfig<string>("ultimoBackupNuvem", "");
  const agora = agoraTexto();
  if (motivo === "abrir" && ultimo.slice(0, 10) === agora.slice(0, 10)) return;
  if (motivo === "fechar" && ultimo && Date.now() - new Date(ultimo.replace(" ", "T")).getTime() < 10 * 60_000) return;
  await backupNaNuvem().catch(() => {});
}
