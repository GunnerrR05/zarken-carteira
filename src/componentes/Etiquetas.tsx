import { Star } from "lucide-react";
import type { ClienteInfo } from "../lib/carteira";
import { textoProximoContato } from "../lib/carteira";
import { hoje } from "../lib/datas";

/** Etiqueta colorida: verde = ativo, vermelho = inativo. */
export function EtiquetaSituacao({ situacao }: { situacao: string }) {
  return <span className={`pilula ${situacao === "ATIVO" ? "pilula-verde" : "pilula-vermelha"}`}>{situacao === "ATIVO" ? "Ativo" : "Inativo"}</span>;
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
