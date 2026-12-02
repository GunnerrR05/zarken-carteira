import { lerConfig, salvarConfig } from "../db/db";

/**
 * Senha e código de recuperação nunca ficam guardados em texto:
 * guardamos só um resumo (PBKDF2 com sal aleatório).
 */
interface Protegido {
  sal: string;
  resumo: string;
}

const ITERACOES = 200_000;
const MAX_TENTATIVAS = 3;

const paraBase64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const deBase64 = (texto: string) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));

async function resumir(texto: string, sal: Uint8Array): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(texto), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: ITERACOES },
    chave,
    256,
  );
  return paraBase64(bits);
}

async function proteger(texto: string): Promise<Protegido> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return { sal: paraBase64(sal), resumo: await resumir(texto, sal) };
}

async function conferir(texto: string, protegido: Protegido | null): Promise<boolean> {
  if (!protegido) return false;
  return (await resumir(texto, deBase64(protegido.sal))) === protegido.resumo;
}

export async function senhaCriada(): Promise<boolean> {
  return (await lerConfig<Protegido | null>("senha", null)) !== null;
}

export async function criarAcesso(senha: string, codigo: string) {
  await salvarConfig("senha", await proteger(senha));
  await salvarConfig("codigoRecuperacao", await proteger(codigo.trim()));
  await salvarConfig("tentativasErradas", 0);
}

export async function tentativasErradas(): Promise<number> {
  return lerConfig("tentativasErradas", 0);
}

export async function precisaCodigo(): Promise<boolean> {
  return (await tentativasErradas()) >= MAX_TENTATIVAS;
}

/** Devolve quantas tentativas ainda restam (0 = agora pede o código). */
export async function entrar(senha: string): Promise<{ ok: boolean; restantes: number }> {
  if (await precisaCodigo()) return { ok: false, restantes: 0 };
  if (await conferir(senha, await lerConfig<Protegido | null>("senha", null))) {
    await salvarConfig("tentativasErradas", 0);
    return { ok: true, restantes: MAX_TENTATIVAS };
  }
  const erros = (await tentativasErradas()) + 1;
  await salvarConfig("tentativasErradas", erros);
  return { ok: false, restantes: Math.max(0, MAX_TENTATIVAS - erros) };
}

export async function conferirCodigo(codigo: string): Promise<boolean> {
  return conferir(codigo.trim(), await lerConfig<Protegido | null>("codigoRecuperacao", null));
}

export async function trocarSenha(novaSenha: string) {
  await salvarConfig("senha", await proteger(novaSenha));
  await salvarConfig("tentativasErradas", 0);
}

export async function conferirSenhaAtual(senha: string): Promise<boolean> {
  return conferir(senha, await lerConfig<Protegido | null>("senha", null));
}

export async function trocarCodigo(novoCodigo: string) {
  await salvarConfig("codigoRecuperacao", await proteger(novoCodigo.trim()));
}
