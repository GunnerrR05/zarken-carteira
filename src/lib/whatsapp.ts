import { lerConfig } from "../db/db";
import { somenteDigitos } from "./texto";

export type ModoWhatsApp = "aplicativo" | "web";

/** Número no formato internacional (55 + DDD + número). */
export function numeroWhatsApp(telefone: string): string {
  const d = somenteDigitos(telefone);
  if (!d) return "";
  return d.startsWith("55") && d.length >= 12 ? d : `55${d}`;
}

/** Abre a conversa do contato no WhatsApp (aplicativo do Windows ou WhatsApp Web). */
export async function abrirWhatsApp(telefone: string, mensagem?: string): Promise<boolean> {
  const numero = numeroWhatsApp(telefone);
  if (!numero) return false;
  const modo = await lerConfig<ModoWhatsApp>("whatsappModo", "aplicativo");
  const texto = mensagem ? `&text=${encodeURIComponent(mensagem)}` : "";
  if (modo === "aplicativo") {
    window.location.href = `whatsapp://send?phone=${numero}${texto}`;
  } else {
    window.open(`https://web.whatsapp.com/send?phone=${numero}${texto}`, "_blank", "noopener");
  }
  return true;
}

export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}
