import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

/**
 * Ordenar uma tabela clicando no título da coluna:
 * 1º clique = crescente (A→Z, mais antigo → mais novo), 2º = decrescente, 3º = volta à ordem padrão.
 * Campos vazios ficam sempre no fim.
 */

export type ValorOrdem = string | number | null | undefined;
export type Direcao = "asc" | "desc";

const comparador = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function vazio(v: ValorOrdem) {
  return v === null || v === undefined || v === "";
}

export function useOrdenacao<T, C extends string>(valores: Record<C, (item: T) => ValorOrdem>, desempate?: (item: T) => string) {
  const [ordem, setOrdem] = useState<{ coluna: C; direcao: Direcao } | null>(null);

  function alternar(coluna: C) {
    setOrdem((atual) =>
      atual?.coluna !== coluna ? { coluna, direcao: "asc" } : atual.direcao === "asc" ? { coluna, direcao: "desc" } : null,
    );
  }

  /** Devolve a lista ordenada (ou a própria lista, se nenhuma coluna foi escolhida). */
  function ordenar(lista: T[]): T[] {
    if (!ordem) return lista;
    const pegar = valores[ordem.coluna];
    const sinal = ordem.direcao === "asc" ? 1 : -1;
    return [...lista].sort((a, b) => {
      const va = pegar(a);
      const vb = pegar(b);
      if (vazio(va) || vazio(vb)) return vazio(va) === vazio(vb) ? 0 : vazio(va) ? 1 : -1;
      const r = typeof va === "number" && typeof vb === "number" ? va - vb : comparador.compare(String(va), String(vb));
      return r * sinal || (desempate ? comparador.compare(desempate(a), desempate(b)) : 0);
    });
  }

  /** Cabeçalho clicável da coluna (use como {titulo("empresa", "Empresa")}). */
  function titulo(coluna: C, children: ReactNode) {
    const ativa = ordem?.coluna === coluna;
    const Icone = !ativa ? ArrowUpDown : ordem!.direcao === "asc" ? ArrowUp : ArrowDown;
    return (
      <th key={coluna} aria-sort={ativa ? (ordem!.direcao === "asc" ? "ascending" : "descending") : "none"}>
        <button
          className={`titulo-ordenavel ${ativa ? "ativo" : ""}`}
          onClick={() => alternar(coluna)}
          title={!ativa ? "Ordenar por esta coluna" : ordem!.direcao === "asc" ? "Inverter a ordem" : "Voltar à ordem padrão"}
        >
          {children}
          <Icone size={14} aria-hidden />
        </button>
      </th>
    );
  }

  return { ordem, ordenar, titulo };
}
