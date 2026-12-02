/**
 * Cofre: criptografia de todos os dados guardados no computador.
 *
 * - Uma chave mestra aleatória (32 bytes) protege os dados (AES-256-GCM).
 * - A chave mestra fica guardada duas vezes, trancada pela senha e pelo
 *   código de recuperação (PBKDF2 com 310 mil iterações → AES-GCM).
 * - A chave só existe na memória enquanto o app está desbloqueado.
 *   Bloquear apaga a chave da memória.
 * - Sem a senha ou o código, os dados não podem ser lidos (nem por nós).
 */

export interface Cifra {
  iv: Uint8Array;
  dados: ArrayBuffer;
}

export interface ChaveTrancada {
  sal: Uint8Array;
  iv: Uint8Array;
  trancada: ArrayBuffer;
}

const ITERACOES = 310_000;

let chaveDados: CryptoKey | null = null;
let chaveHmac: CryptoKey | null = null;
let mestraAberta: Uint8Array | null = null;

const codificador = new TextEncoder();
const decodificador = new TextDecoder();

async function chaveDaSenha(texto: string, sal: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", codificador.encode(texto), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sal as BufferSource, iterations: ITERACOES },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function trancar(mestra: Uint8Array, segredo: string): Promise<ChaveTrancada> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const kek = await chaveDaSenha(segredo, sal);
  const trancada = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, kek, mestra as BufferSource);
  return { sal, iv, trancada };
}

/** Devolve a chave mestra, ou null se o segredo estiver errado. */
async function destrancar(t: ChaveTrancada, segredo: string): Promise<Uint8Array | null> {
  try {
    const kek = await chaveDaSenha(segredo, t.sal);
    const aberta = await crypto.subtle.decrypt({ name: "AES-GCM", iv: t.iv as BufferSource }, kek, t.trancada);
    return new Uint8Array(aberta);
  } catch {
    return null;
  }
}

async function carregarMestra(mestra: Uint8Array) {
  const base = await crypto.subtle.importKey("raw", mestra as BufferSource, "HKDF", false, ["deriveKey"]);
  const hkdf = (info: string) => ({
    name: "HKDF",
    hash: "SHA-256",
    salt: new Uint8Array(0),
    info: codificador.encode(info),
  });
  chaveDados = await crypto.subtle.deriveKey(hkdf("zarken-dados"), base, { name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
  chaveHmac = await crypto.subtle.deriveKey(hkdf("zarken-indice"), base, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  mestraAberta = mestra;
}

export function cofreAberto(): boolean {
  return chaveDados !== null;
}

export function fecharCofre() {
  chaveDados = null;
  chaveHmac = null;
  if (mestraAberta) mestraAberta.fill(0);
  mestraAberta = null;
}

/** Primeiro acesso: cria a chave mestra e tranca com a senha e com o código. */
export async function criarCofre(senha: string, codigo: string) {
  const mestra = crypto.getRandomValues(new Uint8Array(32));
  const pelaSenha = await trancar(mestra, senha);
  const peloCodigo = await trancar(mestra, codigo);
  await carregarMestra(mestra);
  return { pelaSenha, peloCodigo };
}

export async function abrirCofre(t: ChaveTrancada, segredo: string): Promise<boolean> {
  const mestra = await destrancar(t, segredo);
  if (!mestra) return false;
  await carregarMestra(mestra);
  return true;
}

/** Tranca de novo a chave mestra (já aberta) com outro segredo — ao trocar senha ou código. */
export async function retrancar(novoSegredo: string): Promise<ChaveTrancada> {
  if (!mestraAberta) throw new Error("Cofre fechado.");
  return trancar(mestraAberta, novoSegredo);
}

function exigirChave(): CryptoKey {
  if (!chaveDados) throw new Error("O app está bloqueado.");
  return chaveDados;
}

export async function cifrar(valor: unknown): Promise<Cifra> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    exigirChave(),
    codificador.encode(JSON.stringify(valor)),
  );
  return { iv, dados };
}

export async function decifrar<T>(c: Cifra): Promise<T> {
  const aberto = await crypto.subtle.decrypt({ name: "AES-GCM", iv: c.iv as BufferSource }, exigirChave(), c.dados);
  return JSON.parse(decodificador.decode(aberto)) as T;
}

/** Impressão digital de um texto (para índices como "já importei esta linha?"), sem revelar o texto. */
export async function digital(texto: string): Promise<string> {
  if (!chaveHmac) throw new Error("O app está bloqueado.");
  const assinatura = await crypto.subtle.sign("HMAC", chaveHmac, codificador.encode(texto));
  return btoa(String.fromCharCode(...new Uint8Array(assinatura)));
}
