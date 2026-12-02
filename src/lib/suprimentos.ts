import { useLiveQuery } from "dexie-react-hooks";
import { carregarClientesComVendas, type DataISO, type Venda } from "../db/db";
import { montarInfo, type ClienteInfo } from "./carteira";
import { diasEntre, hoje, somarDias } from "./datas";
import { ofertaDe } from "./acoes";

/** Opções de ciclo que a Anna pode escolher. */
export const CICLOS = [7, 14, 30, 45, 60, 90];
/** Usado só quando o cliente tem uma única compra e ela ainda não escolheu o ciclo. */
export const CICLO_PADRAO = 30;
/** A oferta vai 3 dias antes do fim do ciclo. */
export const ANTECEDENCIA = 3;
/** Depois de oferecer, volta a cobrar a resposta em 7 dias. */
export const RETORNO_OFERTA = 7;

export type EstadoOferta = "atrasada" | "hoje" | "semana" | "futura";

export interface InfoSuprimento {
  i: ClienteInfo;
  ciclo: number;
  origemCiclo: "escolhido" | "sugerido" | "padrão";
  cicloSugerido: number | null;
  costuma: string;
  proximaOferta: DataISO;
  estado: EstadoOferta;
  aguardandoResposta: boolean;
}

/** Média de dias entre as datas de compra (dias diferentes). */
export function cicloPelaMedia(vendas: Venda[]): number | null {
  const datas = [...new Set(vendas.filter((v) => !v.manual || v.total > 0).map((v) => v.data))].sort();
  if (datas.length < 2) return null;
  const intervalos = datas.slice(1).map((d, k) => diasEntre(datas[k], d));
  return Math.max(1, Math.round(intervalos.reduce((s, n) => s + n, 0) / intervalos.length));
}

/** Os 2 itens que o cliente mais comprou no último ano. */
export function oQueCostumaComprar(vendas: Venda[], dia = hoje()): string {
  const desde = somarDias(dia, -365);
  const contagem = new Map<string, number>();
  for (const v of vendas) {
    if (v.data < desde) continue;
    const item = v.codItem || v.descricao || v.tipo;
    if (item) contagem.set(item, (contagem.get(item) ?? 0) + 1);
  }
  return [...contagem.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([item]) => item)
    .join(" · ");
}

export function calcularSuprimento(i: ClienteInfo, vendas: Venda[], dia = hoje()): InfoSuprimento | null {
  const ultima = i.c.ultimaCompra ?? i.ultimaCompra;
  if (!ultima) return null;
  const sugerido = cicloPelaMedia(vendas);
  const ciclo = i.c.cicloDias ?? sugerido ?? CICLO_PADRAO;
  const origemCiclo = i.c.cicloDias ? "escolhido" : sugerido ? "sugerido" : "padrão";
  const oferta = ofertaDe(i.c);
  const pelaCompra = somarDias(ultima, ciclo - ANTECEDENCIA);

  let proximaOferta = pelaCompra;
  let aguardandoResposta = false;
  if (oferta.resultado === "Adiado" && oferta.adiadoAte) {
    proximaOferta = oferta.adiadoAte;
  } else if (oferta.resultado === "Ofertado" && oferta.ultimaOferta && oferta.ultimaOferta >= ultima) {
    // Já ofereceu depois da última compra: cobra a resposta alguns dias depois.
    aguardandoResposta = true;
    proximaOferta = somarDias(oferta.ultimaOferta, RETORNO_OFERTA);
  }

  const estado: EstadoOferta =
    proximaOferta < dia ? "atrasada" : proximaOferta === dia ? "hoje" : proximaOferta <= somarDias(dia, 7) ? "semana" : "futura";

  return {
    i,
    ciclo,
    origemCiclo,
    cicloSugerido: sugerido,
    costuma: oQueCostumaComprar(vendas, dia),
    proximaOferta,
    estado,
    aguardandoResposta,
  };
}

/** Suprimentos de todos os clientes ativos (não arquivados). */
export function useSuprimentos(): InfoSuprimento[] | undefined {
  return useLiveQuery(async () => {
    const dia = hoje();
    const { clientes, vendasPorCliente } = await carregarClientesComVendas((c) => !c.arquivado);
    const infos = montarInfo(clientes, dia).filter((i) => !i.c.arquivado && i.situacao === "ATIVO");
    return infos
      .map((i) => calcularSuprimento(i, vendasPorCliente.get(i.id) ?? [], dia))
      .filter((x): x is InfoSuprimento => x !== null)
      .sort((a, b) => a.proximaOferta.localeCompare(b.proximaOferta));
  });
}
