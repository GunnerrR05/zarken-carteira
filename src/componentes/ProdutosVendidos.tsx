import { useEffect, useMemo, useState } from "react";
import { FileDown, Search } from "lucide-react";
import type { Venda } from "../db/db";
import { useOrdenacao } from "./Ordenacao";
import { agruparProdutos, medidaTexto, type LinhaProduto, type Nivel } from "../lib/produtos";
import { exportarExcel } from "../lib/excel";
import { capitalizar, formatarMoeda, formatarNumero, normalizar } from "../lib/texto";

const NIVEIS: { id: Nivel; nome: string; explica: string }[] = [
  { id: "segmento", nome: "Segmento", explica: "Total por linha (Sublimação, Solvente, UV…)" },
  { id: "modelo", nome: "Modelo", explica: "Tintas com todas as cores juntas (ex.: T46C da F6370)" },
  { id: "produto", nome: "Produto", explica: "Cada produto/cor separado (ex.: Cyan, Magenta, Kit de limpeza)" },
];

type Coluna = "nome" | "codigo" | "segmento" | "categoria" | "unidades" | "litros" | "metros" | "medida" | "valor" | "participacao";

export const bonito = (t: string) => capitalizar(t).replace(/\bUv\b/, "UV").replace(/\bDt([gf])\b/i, (m) => m.toUpperCase());

/** "Produtos vendidos": quantidade (unidades), litros/metros e valor, em 3 níveis, com filtros. */
export interface EstadoProdutos {
  nivel: Nivel;
  nomeNivel: string;
  filtros: string;
  linhas: LinhaProduto[];
  total: { unidades: number; litros: number; metros: number; valor: number };
}

export function ProdutosVendidos({ vendas, aoMudar }: { vendas: Venda[]; aoMudar?: (e: EstadoProdutos) => void }) {
  const [nivel, setNivel] = useState<Nivel>("segmento");
  const [categoria, setCategoria] = useState("");
  const [segmento, setSegmento] = useState("");
  const [busca, setBusca] = useState("");

  const categorias = useMemo(() => [...new Set(vendas.map((v) => v.tipo).filter(Boolean))].sort(), [vendas]);
  const segmentos = useMemo(() => [...new Set(vendas.map((v) => (v.linha || "SEM SEGMENTO").toUpperCase()))].sort(), [vendas]);

  const filtradas = useMemo(() => {
    const b = normalizar(busca);
    return vendas
      .filter((v) => !categoria || v.tipo === categoria)
      .filter((v) => !segmento || (v.linha || "SEM SEGMENTO").toUpperCase() === segmento)
      .filter((v) => !b || normalizar(`${v.codItem} ${v.descricao} ${v.sku ?? ""}`).includes(b));
  }, [vendas, categoria, segmento, busca]);

  const linhas = useMemo(() => agruparProdutos(filtradas, nivel), [filtradas, nivel]);
  const total = useMemo(
    () =>
      linhas.reduce(
        (t, l) => ({ unidades: t.unidades + l.unidades, litros: t.litros + l.litros, metros: t.metros + l.metros, valor: t.valor + l.valor }),
        { unidades: 0, litros: 0, metros: 0, valor: 0 },
      ),
    [linhas],
  );

  const { ordem, ordenar, titulo } = useOrdenacao<LinhaProduto, Coluna>(
    {
      nome: (l) => l.nome,
      codigo: (l) => l.codigo,
      segmento: (l) => l.segmento,
      categoria: (l) => l.categoria,
      unidades: (l) => l.unidades,
      litros: (l) => l.litros || null,
      metros: (l) => l.metros || null,
      medida: (l) => l.litros || l.metros || null,
      valor: (l) => l.valor,
      participacao: (l) => l.valor,
    },
    (l) => l.nome,
  );
  // Sem coluna escolhida: maior valor primeiro.
  const visiveis = useMemo(
    () => (ordem ? ordenar(linhas) : [...linhas].sort((a, b) => b.valor - a.valor)),
    [linhas, ordem, ordenar],
  );

  // Conta para a tela de cima o que está sendo mostrado (usado no PDF).
  useEffect(() => {
    aoMudar?.({
      nivel,
      nomeNivel: NIVEIS.find((n) => n.id === nivel)!.nome,
      filtros: [categoria && `Categoria: ${bonito(categoria)}`, segmento && `Segmento: ${bonito(segmento)}`, busca && `Busca: "${busca}"`]
        .filter(Boolean)
        .join(" · "),
      linhas: visiveis,
      total,
    });
  }, [aoMudar, nivel, categoria, segmento, busca, visiveis, total]);

  const num = (n: number, casas = 0) => formatarNumero(n, casas);
  const pct = (v: number) => (total.valor ? `${num((v / total.valor) * 100, 1)}%` : "—");

  function exportar() {
    exportarExcel(
      `produtos-vendidos-${nivel}.xlsx`,
      `Por ${NIVEIS.find((n) => n.id === nivel)!.nome}`,
      visiveis.map((l) =>
        nivel === "segmento"
          ? {
              Segmento: l.nome,
              Unidades: l.unidades,
              "Litros (tinta)": Number(l.litros.toFixed(1)),
              "Metros (papel)": Number(l.metros.toFixed(0)),
              "Valor (R$)": Number(l.valor.toFixed(2)),
              "% do valor": total.valor ? Number(((l.valor / total.valor) * 100).toFixed(1)) : 0,
            }
          : {
              [nivel === "modelo" ? "Modelo" : "Produto"]: l.nome,
              Código: l.codigo,
              Segmento: l.segmento,
              Categoria: l.categoria,
              Unidades: l.unidades,
              "Litros (tinta)": Number(l.litros.toFixed(1)),
              "Metros (papel)": Number(l.metros.toFixed(0)),
              "Valor (R$)": Number(l.valor.toFixed(2)),
            },
      ),
    );
  }

  return (
    <section className="cartao-grafico produtos-vendidos">
      <div className="titulo-com-acoes">
        <h2 className="titulo-secao">Produtos vendidos</h2>
        <button onClick={exportar} disabled={!visiveis.length}>
          <FileDown size={16} aria-hidden /> Exportar Excel
        </button>
      </div>

      <div className="barra-produtos">
        <div className="ver-por-grupo" role="radiogroup" aria-label="Ver por">
          <span>Ver por:</span>
          {NIVEIS.map((n) => (
            <button
              key={n.id}
              role="radio"
              aria-checked={nivel === n.id}
              className={nivel === n.id ? "ativo" : ""}
              title={n.explica}
              onClick={() => setNivel(n.id)}
            >
              {n.nome}
            </button>
          ))}
        </div>
        <label className="campo">
          <span>Categoria</span>
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {bonito(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Segmento</span>
          <select value={segmento} onChange={(e) => setSegmento(e.target.value)}>
            <option value="">Todos</option>
            {segmentos.map((s) => (
              <option key={s} value={s}>
                {bonito(s)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo campo-busca">
          <span>Buscar produto (nome ou código)</span>
          <span className="com-icone">
            <Search size={15} aria-hidden />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="ex.: F6370, kit limpeza, T46C" />
          </span>
        </label>
        {(categoria || segmento || busca) && (
          <button
            onClick={() => {
              setCategoria("");
              setSegmento("");
              setBusca("");
            }}
          >
            Limpar
          </button>
        )}
      </div>
      <p className="dica">
        {NIVEIS.find((n) => n.id === nivel)!.explica}. Só as linhas dos relatórios importados (compras registradas à mão
        não entram aqui). Clique no título da coluna para ordenar.
      </p>

      <div className="tabela-caixa tabela-produtos">
        <table className="tabela">
          <thead>
            <tr>
              {nivel === "segmento" ? (
                <>
                  {titulo("nome", "Segmento")}
                  {titulo("unidades", "Unidades")}
                  {titulo("litros", "Litros (tinta)")}
                  {titulo("metros", "Metros (papel)")}
                  {titulo("valor", "Valor")}
                  {titulo("participacao", "% do valor")}
                </>
              ) : (
                <>
                  {titulo("nome", nivel === "modelo" ? "Modelo" : "Produto")}
                  {titulo("codigo", "Código")}
                  {titulo("segmento", "Segmento")}
                  {titulo("categoria", "Categoria")}
                  {titulo("unidades", "Unidades")}
                  {titulo("medida", "Litros / Metros")}
                  {titulo("valor", "Valor")}
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l) =>
              nivel === "segmento" ? (
                <tr key={l.chave}>
                  <td>
                    <b>{bonito(l.nome)}</b>
                  </td>
                  <td className="num">{num(l.unidades)}</td>
                  <td className="num">{l.litros ? `${num(l.litros, 1)} L` : "—"}</td>
                  <td className="num">{l.metros ? `${num(l.metros)} m` : "—"}</td>
                  <td className="num">{formatarMoeda(l.valor)}</td>
                  <td className="num">{pct(l.valor)}</td>
                </tr>
              ) : (
                <tr key={l.chave}>
                  <td className="celula-longa" title={l.nome}>
                    <b>{l.nome}</b>
                  </td>
                  <td className={l.codigo ? "" : "txt-apagado"}>{l.codigo || "—"}</td>
                  <td>{bonito(l.segmento)}</td>
                  <td>{bonito(l.categoria)}</td>
                  <td className="num">{num(l.unidades)}</td>
                  <td className="num">{medidaTexto(l, num)}</td>
                  <td className="num">{formatarMoeda(l.valor)}</td>
                </tr>
              ),
            )}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={7} className="vazio">
                  Nenhuma venda com esses filtros no período.
                </td>
              </tr>
            )}
          </tbody>
          {visiveis.length > 0 && (
            <tfoot>
              <tr>
                <td>
                  <b>Total</b> <span className="dica">({visiveis.length} {visiveis.length === 1 ? "linha" : "linhas"})</span>
                </td>
                {nivel === "segmento" ? (
                  <>
                    <td className="num">{num(total.unidades)}</td>
                    <td className="num">{total.litros ? `${num(total.litros, 1)} L` : "—"}</td>
                    <td className="num">{total.metros ? `${num(total.metros)} m` : "—"}</td>
                    <td className="num">{formatarMoeda(total.valor)}</td>
                    <td className="num">100%</td>
                  </>
                ) : (
                  <>
                    <td />
                    <td />
                    <td />
                    <td className="num">{num(total.unidades)}</td>
                    <td className="num">
                      {[total.litros ? `${num(total.litros, 1)} L` : "", total.metros ? `${num(total.metros)} m` : ""]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                    <td className="num">{formatarMoeda(total.valor)}</td>
                  </>
                )}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}
