import type { Venda } from "../db/db";
import { normalizar } from "./texto";

/**
 * "Produtos vendidos": agrupa as linhas do relatório em 3 níveis.
 *  - segmento: coluna LINHA (Sublimação, Solvente, UV...)
 *  - modelo:   tintas pelo modelo (4 primeiros caracteres do SKU: T46C220 → T46C, todas as cores);
 *              os outros produtos ficam como o próprio produto
 *  - produto:  pelo SKU (junta nomes diferentes do mesmo código, ex.: "CYAN" e "CYAN I");
 *              sem SKU (ou SKU "TODOS"), pelo nome do item
 * Unidades = EXPEDIDA · Litros (tinta) e Metros (papel) = MED.TOT · Valor = TOTAL LIQUIDO.
 */

export type Nivel = "segmento" | "modelo" | "produto";

export interface LinhaProduto {
  chave: string;
  nome: string;
  codigo: string;
  segmento: string;
  categoria: string;
  unidades: number;
  litros: number;
  metros: number;
  valor: number;
}

const SKU_GENERICO = new Set(["", "TODOS", "#N/A"]);

function chaveProduto(v: Venda): { chave: string; codigo: string } {
  const sku = (v.sku ?? "").trim().toUpperCase();
  if (!SKU_GENERICO.has(sku)) return { chave: `sku:${sku}`, codigo: sku };
  // Sem código: agrupa pelo nome do item.
  const nome = normalizar(v.codItem || v.descricao || v.tipo);
  return { chave: `item:${nome}`, codigo: "" };
}

/** Tintas Epson: T46C220 → T46C (modelo), o resto é a cor. */
function chaveModelo(v: Venda): { chave: string; codigo: string } {
  const p = chaveProduto(v);
  if (v.tipo === "TINTA" && p.codigo.length >= 7 && /^[A-Z]\d{2}[A-Z0-9]/.test(p.codigo)) {
    const modelo = p.codigo.slice(0, 4);
    return { chave: `modelo:${modelo}`, codigo: modelo };
  }
  return p;
}

/** Nome mais usado no grupo (para "CYAN", "CYAN I", "CYAN 1LT" → o mais frequente). */
function nomeMaisUsado(contagem: Map<string, number>): string {
  return [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** Palavras em comum no começo dos nomes ("TINTA F6370 CYAN" + "TINTA F6370 MAGENTA" → "TINTA F6370"). */
function comecoComum(nomes: string[]): string {
  if (nomes.length === 0) return "";
  const partes = nomes.map((n) => n.split(/\s+/));
  const comum: string[] = [];
  for (let k = 0; k < partes[0].length; k++) {
    const palavra = partes[0][k];
    if (partes.every((p) => p[k] === palavra)) comum.push(palavra);
    else break;
  }
  return comum.join(" ");
}

export function agruparProdutos(vendas: Venda[], nivel: Nivel): LinhaProduto[] {
  const grupos = new Map<
    string,
    LinhaProduto & { nomes: Map<string, number>; segmentos: Map<string, number>; categorias: Map<string, number> }
  >();
  for (const v of vendas) {
    const segmento = (v.linha || "SEM SEGMENTO").toUpperCase();
    const id =
      nivel === "segmento" ? { chave: `seg:${segmento}`, codigo: "" } : nivel === "modelo" ? chaveModelo(v) : chaveProduto(v);
    let g = grupos.get(id.chave);
    if (!g) {
      g = {
        chave: id.chave,
        nome: "",
        codigo: id.codigo,
        segmento: "",
        categoria: "",
        unidades: 0,
        litros: 0,
        metros: 0,
        valor: 0,
        nomes: new Map(),
        segmentos: new Map(),
        categorias: new Map(),
      };
      grupos.set(id.chave, g);
    }
    const nomeItem = (v.codItem || v.descricao || v.tipo).trim().toUpperCase();
    g.nomes.set(nomeItem, (g.nomes.get(nomeItem) ?? 0) + 1);
    g.segmentos.set(segmento, (g.segmentos.get(segmento) ?? 0) + 1);
    g.categorias.set(v.tipo, (g.categorias.get(v.tipo) ?? 0) + 1);
    g.unidades += v.quantidade || 0;
    if (v.tipo === "TINTA") g.litros += v.medidaTotal || 0;
    if (v.tipo === "PAPEL") g.metros += v.medidaTotal || 0;
    g.valor += v.total || 0;
  }

  return [...grupos.values()].map(({ nomes, segmentos, categorias, ...g }) => {
    let nome: string;
    if (nivel === "segmento") nome = g.chave.slice(4);
    else if (g.chave.startsWith("modelo:")) {
      const comum = comecoComum([...nomes.keys()]);
      nome = comum && comum !== "TINTA" ? `${comum} (todas as cores)` : `TINTA ${g.codigo} (todas as cores)`;
    } else nome = nomeMaisUsado(nomes);
    return {
      ...g,
      nome,
      segmento: [...segmentos.keys()].length > 1 ? `${nomeMaisUsado(segmentos)} +` : nomeMaisUsado(segmentos),
      categoria: [...categorias.keys()].length > 1 ? "Várias" : nomeMaisUsado(categorias),
    };
  });
}

/** Medida principal do grupo, para mostrar numa coluna só (nível modelo/produto). */
export function medidaTexto(l: LinhaProduto, formatar: (n: number, casas: number) => string): string {
  const partes: string[] = [];
  if (l.litros) partes.push(`${formatar(l.litros, 1)} L`);
  if (l.metros) partes.push(`${formatar(l.metros, 0)} m`);
  return partes.join(" · ") || "—";
}
