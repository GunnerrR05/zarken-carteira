import { Star } from "lucide-react";
import type { ClienteInfo } from "../lib/carteira";
import { textoProximoContato } from "../lib/carteira";
import { hoje } from "../lib/datas";

const SITUACAO_VISUAL: Record<string, [string, string]> = {
  ATIVO: ["Ativo", "pilula-verde"],
  INATIVO: ["Inativo", "pilula-vermelha"],
  PROSPECT: ["Prospect", "pilula-azul"],
  SUSPENSO: ["Suspenso", "pilula-cinza"],
};

/** Etiqueta colorida: verde = ativo, vermelho = inativo, azul = prospect, cinza = suspenso. */
export function EtiquetaSituacao({ situacao }: { situacao: string }) {
  const [nome, cor] = SITUACAO_VISUAL[situacao] ?? [situacao, "pilula-cinza"];
  return <span className={`pilula ${cor}`}>{nome}</span>;
}

export function EtiquetaVip({ vip }: { vip: boolean }) {
  if (!vip) return <span className="txt-apagado">—</span>;
  return (
    <span className="pilula pilula-ouro">
      <Star size={12} fill="currentColor" aria-hidden /> VIP
    </span>
  );
}

/** Próximo contato: vermelho se atrasado/esquecido, azul se é hoje. */
export function EtiquetaProximoContato({ i }: { i: ClienteInfo }) {
  const p = textoProximoContato(i);
  if (p.alerta) return <span className="pilula pilula-vermelha">{p.texto}</span>;
  if (i.c.proximoContato === hoje()) return <span className="pilula pilula-azul">Hoje</span>;
  return <span className={p.texto === "—" ? "txt-apagado" : ""}>{p.texto}</span>;
}
