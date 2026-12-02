import type { Cliente } from "../db/db";

export function saudacao(agora = new Date()): string {
  const h = agora.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Troca os campos da mensagem pelos dados do cliente.
 * {nome} vazio: some junto com a vírgula ("Bom dia, {nome}!" vira "Bom dia!").
 */
export function preencherMensagem(texto: string, c: Cliente, extras: Record<string, string> = {}): string {
  const nome = c.contatoNome.trim();
  let t = texto;
  if (!nome) t = t.replace(/,?\s*\{nome\}/g, "");
  const campos: Record<string, string> = {
    nome,
    empresa: c.empresa,
    saudacao: saudacao(),
    ...extras,
  };
  // Equipamento vazio: o campo continua visível para ela perceber antes de enviar.
  if (c.equipamento.trim()) campos.equipamento = c.equipamento.trim();
  return t.replace(/\{(\w+)\}/g, (todo, chave: string) => (chave in campos ? campos[chave] : todo));
}
