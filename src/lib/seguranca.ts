import { lerConfig, salvarConfig } from "../db/db";
import { abrirCofre, criarCofre, fecharCofre, retrancar, type ChaveTrancada } from "./cofre";

/**
 * A senha e o código de recuperação nunca são guardados. O que fica guardado
 * é a chave dos dados trancada por cada um deles: se a senha estiver certa,
 * a chave abre; se estiver errada, nada abre.
 */

const MAX_TENTATIVAS = 3;

export async function senhaCriada(): Promise<boolean> {
  return (await lerConfig<ChaveTrancada | null>("chavePelaSenha", null)) !== null;
}

export async function criarAcesso(senha: string, codigo: string) {
  const { pelaSenha, peloCodigo } = await criarCofre(senha, codigo.trim());
  await salvarConfig("chavePelaSenha", pelaSenha);
  await salvarConfig("chavePeloCodigo", peloCodigo);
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
  const trancada = await lerConfig<ChaveTrancada | null>("chavePelaSenha", null);
  if (trancada && (await abrirCofre(trancada, senha))) {
    await salvarConfig("tentativasErradas", 0);
    return { ok: true, restantes: MAX_TENTATIVAS };
  }
  const erros = (await tentativasErradas()) + 1;
  await salvarConfig("tentativasErradas", erros);
  return { ok: false, restantes: Math.max(0, MAX_TENTATIVAS - erros) };
}

/** Abre o cofre com o código de recuperação (depois é obrigatório criar senha nova). */
export async function conferirCodigo(codigo: string): Promise<boolean> {
  const trancada = await lerConfig<ChaveTrancada | null>("chavePeloCodigo", null);
  return !!trancada && abrirCofre(trancada, codigo.trim());
}

/** Troca a senha (o cofre precisa estar aberto). */
export async function trocarSenha(novaSenha: string) {
  await salvarConfig("chavePelaSenha", await retrancar(novaSenha));
  await salvarConfig("tentativasErradas", 0);
}

export async function trocarCodigo(novoCodigo: string) {
  await salvarConfig("chavePeloCodigo", await retrancar(novoCodigo.trim()));
}

/** Confere a senha atual sem mexer nas tentativas (usado em Configurações). */
export async function conferirSenhaAtual(senha: string): Promise<boolean> {
  const trancada = await lerConfig<ChaveTrancada | null>("chavePelaSenha", null);
  return !!trancada && abrirCofre(trancada, senha);
}

export function bloquearDados() {
  fecharCofre();
}
