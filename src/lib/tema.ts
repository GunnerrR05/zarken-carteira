/**
 * Temas do app (mesmos do Zarken Leads). O tema Zarken usa as cores do styles.css;
 * os outros são calculados a partir de uma cor principal.
 */

export interface PreferenciasTema {
  tema: string; // zarken, rosa, ..., personalizado
  cor: string; // usada no tema personalizado
  tamanho: "normal" | "grande" | "muito_grande";
}

export const TEMA_PADRAO: PreferenciasTema = { tema: "zarken", cor: "#4F6F8E", tamanho: "normal" };

export const TEMAS_PRONTOS: Record<string, [string, string]> = {
  zarken: ["Zarken (padrão)", "#4F6F8E"],
  rosa: ["Rosa", "#D4537E"],
  rosa_cha: ["Rosa chá", "#C27C8E"],
  lilas: ["Lilás", "#7F77DD"],
  menta: ["Menta", "#1D9E75"],
  coral: ["Coral", "#D85A30"],
  azul_ceu: ["Azul céu", "#378ADD"],
};

export const TAMANHOS: Record<PreferenciasTema["tamanho"], [string, number]> = {
  normal: ["Normal", 15],
  grande: ["Grande", 16.5],
  muito_grande: ["Muito grande", 18],
};

const paraRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const paraHex = (rgb: number[]) =>
  "#" + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("");
const misturar = (a: string, b: string, t: number) => {
  const x = paraRgb(a);
  const y = paraRgb(b);
  return paraHex(x.map((c, i) => c * (1 - t) + y[i] * t));
};
const clarear = (cor: string, t: number) => misturar(cor, "#ffffff", t);
const escurecer = (cor: string, t: number) => misturar(cor, "#000000", t);

export const corValida = (valor: string) => /^#[0-9a-fA-F]{6}$/.test(valor.trim());

function gerarPaleta(principal: string): Record<string, string> {
  return {
    fundo: clarear(principal, 0.86),
    superficie: clarear(principal, 0.95),
    "superficie-forte": clarear(principal, 0.985),
    texto: escurecer(principal, 0.8),
    "texto-secundario": escurecer(principal, 0.5),
    principal,
    "principal-escuro": escurecer(principal, 0.22),
    "principal-claro": clarear(principal, 0.85),
    campo: clarear(principal, 0.97),
    borda: clarear(principal, 0.68),
    "borda-forte": clarear(principal, 0.5),
    botao: clarear(principal, 0.92),
    "botao-ativo": clarear(principal, 0.78),
    "cabecalho-tabela": escurecer(principal, 0.5),
    "texto-cabecalho": "#ffffff",
    selecao: clarear(principal, 0.8),
  };
}

const NOMES = Object.keys(gerarPaleta("#4F6F8E"));

export function aplicarTema(p: PreferenciasTema) {
  const raiz = document.documentElement;
  const cor = p.tema === "personalizado" ? (corValida(p.cor) ? p.cor : TEMA_PADRAO.cor) : TEMAS_PRONTOS[p.tema]?.[1];
  if (!cor || p.tema === "zarken") {
    for (const n of NOMES) raiz.style.removeProperty(`--${n}`);
  } else {
    for (const [n, v] of Object.entries(gerarPaleta(cor))) raiz.style.setProperty(`--${n}`, v);
  }
  raiz.style.setProperty("--tamanho-base", `${TAMANHOS[p.tamanho]?.[1] ?? 15}px`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", cor ?? TEMA_PADRAO.cor);
}
