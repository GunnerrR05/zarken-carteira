import { useCallback, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileDown, FileText } from "lucide-react";
import { listarClientes, listarVendasPeriodo, type Venda } from "../db/db";
import { Janela } from "../componentes/Janela";
import { deISO, formatarData, formatarDiaMes, hoje, nomeMes, paraISO, somarDias } from "../lib/datas";
import { exportarExcel } from "../lib/excel";
import { bonito, ProdutosVendidos, type EstadoProdutos } from "../componentes/ProdutosVendidos";
import { useAvisos } from "../componentes/Avisos";
import { barraProgresso, cartoes, imagemDoSvg, novoPdf, nota, salvarPdf, secao } from "../lib/pdf";
import { medidaTexto } from "../lib/produtos";
import { formatarMoeda, formatarNumero, normalizar } from "../lib/texto";

/** As 4 categorias do dashboard, cada uma com sua unidade de medida. */
const CATEGORIAS = [
  { tipo: "TINTA", nome: "Tintas", unidade: "L", cor: "var(--serie-1)", medida: (v: Venda) => v.medidaTotal },
  { tipo: "PAPEL", nome: "Papel", unidade: "m", cor: "var(--serie-2)", medida: (v: Venda) => v.medidaTotal },
  { tipo: "CONSUMÍVEIS", nome: "Consumíveis", unidade: "un", cor: "var(--serie-3)", medida: (v: Venda) => v.quantidade },
  { tipo: "PEÇA", nome: "Peças", unidade: "un", cor: "var(--serie-4)", medida: (v: Venda) => v.quantidade },
] as const;

type Tipo = (typeof CATEGORIAS)[number]["tipo"];
type Agrupar = "mes" | "semana";

function inicioPadrao(): string {
  const d = deISO(hoje());
  return paraISO(new Date(d.getFullYear(), d.getMonth() - 5, 1));
}

/** Chave e rótulo do grupo (mês ou semana começando na segunda). */
function grupoDa(data: string, agrupar: Agrupar): { chave: string; rotulo: string } {
  if (agrupar === "mes") {
    const [a, m] = data.split("-").map(Number);
    return { chave: data.slice(0, 7), rotulo: `${nomeMes(m).slice(0, 3)}/${String(a).slice(2)}` };
  }
  const d = deISO(data);
  const segunda = somarDias(data, -((d.getDay() + 6) % 7));
  return { chave: segunda, rotulo: formatarDiaMes(segunda) };
}

export function Dashboard() {
  const [de, setDe] = useState(inicioPadrao());
  const [ate, setAte] = useState(hoje());
  const [agrupar, setAgrupar] = useState<Agrupar>("mes");
  const [uf, setUf] = useState("");
  const [cliente, setCliente] = useState("");
  const [rankingTipo, setRankingTipo] = useState<Tipo>("TINTA");
  const { avisar } = useAvisos();
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const produtosRef = useRef<EstadoProdutos | null>(null);
  const guardarProdutos = useCallback((e: EstadoProdutos) => {
    produtosRef.current = e;
  }, []);

  const dados = useLiveQuery(async () => {
    const [vendas, clientes] = await Promise.all([listarVendasPeriodo(de, ate), listarClientes()]);
    return { vendas, nomes: new Map(clientes.map((c) => [c.id!, c.empresa])) };
  }, [de, ate]);

  const nomeDe = (v: Venda) => (v.clienteId && dados?.nomes.get(v.clienteId)) || v.nomeRelatorio;

  const vendas = useMemo(() => {
    const busca = normalizar(cliente);
    return (dados?.vendas ?? [])
      .filter((v) => CATEGORIAS.some((c) => c.tipo === v.tipo))
      .filter((v) => !uf || v.uf === uf)
      .filter((v) => !busca || normalizar(nomeDe(v)).includes(busca));
  }, [dados, uf, cliente]);

  // Para "Produtos vendidos": só as linhas do relatório (compra à mão não tem produto nem segmento),
  // todos os tipos (não só as 4 categorias), com os mesmos filtros.
  const vendasTodas = useMemo(() => {
    const busca = normalizar(cliente);
    return (dados?.vendas ?? [])
      .filter((v) => !v.manual)
      .filter((v) => !uf || v.uf === uf)
      .filter((v) => !busca || normalizar(nomeDe(v)).includes(busca));
  }, [dados, uf, cliente]);

  const ufs = useMemo(() => [...new Set((dados?.vendas ?? []).map((v) => v.uf).filter(Boolean))].sort(), [dados]);

  const totais = useMemo(
    () =>
      CATEGORIAS.map((c) => {
        const daCat = vendas.filter((v) => v.tipo === c.tipo);
        return {
          ...c,
          valor: daCat.reduce((s, v) => s + v.total, 0),
          medida: daCat.reduce((s, v) => s + c.medida(v), 0),
          unidades: daCat.reduce((s, v) => s + (v.quantidade || 0), 0),
        };
      }),
    [vendas],
  );
  const totalGeral = totais.reduce((s, t) => s + t.valor, 0);

  const grupos = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; valores: Record<string, number> }>();
    // Garante que todos os meses/semanas do período apareçam, mesmo sem venda.
    for (let d = de; d <= ate; d = somarDias(d, agrupar === "mes" ? 28 : 7)) {
      const g = grupoDa(d, agrupar);
      if (!mapa.has(g.chave)) mapa.set(g.chave, { rotulo: g.rotulo, valores: {} });
    }
    const gFim = grupoDa(ate, agrupar);
    if (!mapa.has(gFim.chave)) mapa.set(gFim.chave, { rotulo: gFim.rotulo, valores: {} });
    for (const v of vendas) {
      const g = grupoDa(v.data, agrupar);
      const item = mapa.get(g.chave) ?? { rotulo: g.rotulo, valores: {} };
      item.valores[v.tipo] = (item.valores[v.tipo] ?? 0) + v.total;
      mapa.set(g.chave, item);
    }
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([chave, g]) => ({ chave, ...g }));
  }, [vendas, de, ate, agrupar]);

  const categoriaRanking = CATEGORIAS.find((c) => c.tipo === rankingTipo)!;
  const ranking = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const v of vendas) {
      if (v.tipo !== rankingTipo) continue;
      const n = nomeDe(v);
      mapa.set(n, (mapa.get(n) ?? 0) + categoriaRanking.medida(v));
    }
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [vendas, rankingTipo]);

  function limpar() {
    setDe(inicioPadrao());
    setAte(hoje());
    setAgrupar("mes");
    setUf("");
    setCliente("");
  }

  async function exportarPdf() {
    setGerandoPdf(true);
    try {
      const filtros = [
        `Agrupado por ${agrupar === "mes" ? "mês" : "semana"}`,
        uf ? `UF: ${uf}` : "Todas as UFs",
        cliente ? `Cliente: "${cliente}"` : "Todos os clientes",
      ].join(" · ");
      const pdf = await novoPdf("Dashboard de Vendas", `${formatarData(de)} a ${formatarData(ate)}`, filtros);
      const cores: Record<string, [number, number, number]> = {
        TINTA: [37, 125, 224],
        PAPEL: [244, 114, 48],
        "CONSUMÍVEIS": [0, 184, 148],
        "PEÇA": [242, 166, 0],
      };
      cartoes(
        pdf,
        totais.map((t) => ({
          rotulo: t.nome,
          valor: `${formatarNumero(t.medida, t.unidade === "L" ? 1 : 0)} ${t.unidade}`,
          detalhe: `${t.unidade !== "un" ? `${formatarNumero(t.unidades, 0)} un · ` : ""}${formatarMoeda(t.valor)}`,
          cor: cores[t.tipo],
        })),
      );

      secao(pdf, `Vendas por ${agrupar === "mes" ? "mês" : "semana"} e categoria (R$)`);
      await imagemDoSvg(pdf, document.querySelector<SVGSVGElement>(".grafico-barras svg"));
      pdf.tabela({
        cabecalho: ["Período", ...CATEGORIAS.map((c) => c.nome), "Total"],
        linhas: grupos.map((g) => [
          g.rotulo,
          ...CATEGORIAS.map((c) => formatarMoeda(g.valores[c.tipo] ?? 0)),
          formatarMoeda(CATEGORIAS.reduce((s, c) => s + (g.valores[c.tipo] ?? 0), 0)),
        ]),
        rodape: ["Total", ...totais.map((t) => formatarMoeda(t.valor)), formatarMoeda(totalGeral)],
        direita: [1, 2, 3, 4, 5],
      });

      secao(pdf, "Participação no período (R$)");
      for (const t of totais) {
        const fracao = totalGeral ? t.valor / totalGeral : 0;
        barraProgresso(pdf, fracao, `${t.nome}: ${formatarNumero(fracao * 100, 1)}% · ${formatarMoeda(t.valor)}`, cores[t.tipo]);
      }

      secao(pdf, `Quem mais comprou ${categoriaRanking.nome.toLowerCase()} (${categoriaRanking.unidade})`);
      pdf.tabela({
        cabecalho: ["#", "Cliente", `Quantidade (${categoriaRanking.unidade})`],
        linhas: ranking.map(([nome, qtd], k) => [String(k + 1), nome, formatarNumero(qtd, categoriaRanking.unidade === "L" ? 1 : 0)]),
        direita: [2],
        larguras: { 0: 10 },
      });

      const p = produtosRef.current;
      if (p) {
        secao(pdf, `Produtos vendidos · por ${p.nomeNivel.toLowerCase()}`);
        if (p.filtros) nota(pdf, p.filtros);
        const num = (n: number, casas = 0) => formatarNumero(n, casas);
        const totalTxt = [p.total.litros ? `${num(p.total.litros, 1)} L` : "", p.total.metros ? `${num(p.total.metros)} m` : ""]
          .filter(Boolean)
          .join(" · ") || "—";
        if (p.nivel === "segmento") {
          pdf.tabela({
            cabecalho: ["Segmento", "Unidades", "Litros (tinta)", "Metros (papel)", "Valor", "% do valor"],
            linhas: p.linhas.map((l) => [
              bonito(l.nome),
              num(l.unidades),
              l.litros ? `${num(l.litros, 1)} L` : "—",
              l.metros ? `${num(l.metros)} m` : "—",
              formatarMoeda(l.valor),
              p.total.valor ? `${num((l.valor / p.total.valor) * 100, 1)}%` : "—",
            ]),
            rodape: [
              "Total",
              num(p.total.unidades),
              p.total.litros ? `${num(p.total.litros, 1)} L` : "—",
              p.total.metros ? `${num(p.total.metros)} m` : "—",
              formatarMoeda(p.total.valor),
              "100%",
            ],
            direita: [1, 2, 3, 4, 5],
          });
        } else {
          pdf.tabela({
            cabecalho: [p.nivel === "modelo" ? "Modelo" : "Produto", "Código", "Segmento", "Categoria", "Unidades", "Litros / Metros", "Valor"],
            linhas: p.linhas.map((l) => [
              l.nome,
              l.codigo || "—",
              bonito(l.segmento),
              bonito(l.categoria),
              num(l.unidades),
              medidaTexto(l, num),
              formatarMoeda(l.valor),
            ]),
            rodape: [`Total (${p.linhas.length} linhas)`, "", "", "", num(p.total.unidades), totalTxt, formatarMoeda(p.total.valor)],
            direita: [4, 5, 6],
            larguras: { 0: 52 },
          });
        }
      }
      nota(pdf, "Valores dos relatórios de vendas importados (TOTAL LIQUIDO) e das compras registradas à mão. Unidades = EXPEDIDA; litros e metros = MED.TOT.");
      salvarPdf(pdf, `dashboard-${de}-a-${ate}.pdf`);
      avisar("PDF do Dashboard gerado (pasta Downloads).");
    } catch (e) {
      avisar(e instanceof Error ? `Não foi possível gerar o PDF: ${e.message}` : "Não foi possível gerar o PDF.", "erro");
    } finally {
      setGerandoPdf(false);
    }
  }

  function exportar() {
    exportarExcel(
      "dashboard.xlsx",
      "Dashboard",
      grupos.map((g) => ({
        Período: g.rotulo,
        ...Object.fromEntries(CATEGORIAS.map((c) => [`${c.nome} (R$)`, Number((g.valores[c.tipo] ?? 0).toFixed(2))])),
        "Total (R$)": Number(CATEGORIAS.reduce((s, c) => s + (g.valores[c.tipo] ?? 0), 0).toFixed(2)),
      })),
    );
  }

  return (
    <Janela
      titulo="Dashboard de Vendas"
      resumo={`${formatarData(de)} a ${formatarData(ate)} · ${formatarMoeda(totalGeral)} em Tintas, Papel, Consumíveis e Peças`}
      acoes={
        <>
          <button className="primario" onClick={exportarPdf} disabled={gerandoPdf || !dados}>
            <FileText size={16} aria-hidden /> {gerandoPdf ? "Gerando PDF…" : "Exportar PDF"}
          </button>
          <button onClick={exportar}>
            <FileDown size={16} aria-hidden /> Exportar Excel
          </button>
        </>
      }
    >
      <div className="filtros">
        <label className="campo">
          <span>De</span>
          <input type="date" value={de} max={ate} onChange={(e) => e.target.value && setDe(e.target.value)} />
        </label>
        <label className="campo">
          <span>Até</span>
          <input type="date" value={ate} min={de} onChange={(e) => e.target.value && setAte(e.target.value)} />
        </label>
        <label className="campo">
          <span>Agrupar por</span>
          <select value={agrupar} onChange={(e) => setAgrupar(e.target.value as Agrupar)}>
            <option value="mes">Mês</option>
            <option value="semana">Semana</option>
          </select>
        </label>
        <label className="campo">
          <span>UF</span>
          <select value={uf} onChange={(e) => setUf(e.target.value)}>
            <option value="">Todas</option>
            {ufs.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className="campo campo-busca">
          <span>Cliente</span>
          <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Todos" />
        </label>
        <button onClick={limpar}>Limpar</button>
      </div>

      {!dados ? (
        <p className="dica">Somando as vendas…</p>
      ) : (
        <div className="dashboard">
          <div className="indicadores">
            {totais.map((t) => (
              <div key={t.tipo} className="indicador indicador-categoria">
                <span className="marca-serie" style={{ background: t.cor }} aria-hidden />
                <div>
                  <div className="rotulo">{t.nome}</div>
                  <div className="numero">
                    {formatarNumero(t.medida, t.unidade === "L" ? 1 : 0)} {t.unidade}
                  </div>
                  {t.unidade !== "un" && (
                    <div className="detalhe-valor">
                      {formatarNumero(t.unidades, 0)} {t.unidades === 1 ? "unidade" : "unidades"}
                    </div>
                  )}
                  <div className="detalhe-valor">{formatarMoeda(t.valor)}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="graficos">
            <section className="cartao-grafico grafico-largo">
              <h2 className="titulo-secao">Vendas por {agrupar === "mes" ? "mês" : "semana"} e categoria (R$)</h2>
              <Legenda />
              <BarrasEmpilhadas grupos={grupos} />
            </section>

            <section className="cartao-grafico">
              <h2 className="titulo-secao">Participação no período (R$)</h2>
              <div className="participacao">
                {totais.map((t) => {
                  const pct = totalGeral ? (t.valor / totalGeral) * 100 : 0;
                  return (
                    <div key={t.tipo} className="linha-participacao" title={`${t.nome}: ${formatarMoeda(t.valor)}`}>
                      <span className="nome-serie">
                        <span className="marca-serie" style={{ background: t.cor }} aria-hidden />
                        {t.nome}
                      </span>
                      <div className="trilho">
                        <div className="barra-h" style={{ width: `${pct}%`, background: t.cor }} />
                      </div>
                      <b className="valor-serie">{formatarNumero(pct, 0)}%</b>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="cartao-grafico">
              <div className="titulo-com-acoes">
                <h2 className="titulo-secao">
                  Quem mais comprou {categoriaRanking.nome.toLowerCase()} ({categoriaRanking.unidade})
                </h2>
                <label className="ver-por">
                  Ver por:{" "}
                  <select value={rankingTipo} onChange={(e) => setRankingTipo(e.target.value as Tipo)}>
                    {CATEGORIAS.map((c) => (
                      <option key={c.tipo} value={c.tipo}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="ranking">
                {ranking.length === 0 && <p className="vazio">Sem vendas desta categoria no período.</p>}
                {ranking.map(([nome, qtd], k) => (
                  <div key={nome} className="linha-ranking" title={`${nome}: ${formatarNumero(qtd, 1)} ${categoriaRanking.unidade}`}>
                    <span className="posicao">{k + 1}.</span>
                    <span className="nome-ranking">{nome}</span>
                    <div className="trilho">
                      <div
                        className="barra-h"
                        style={{ width: `${(qtd / ranking[0][1]) * 100}%`, background: "var(--serie-1)" }}
                      />
                    </div>
                    <b className="valor-serie">
                      {formatarNumero(qtd, categoriaRanking.unidade === "L" ? 1 : 0)} {categoriaRanking.unidade}
                    </b>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <ProdutosVendidos vendas={vendasTodas} aoMudar={guardarProdutos} />

          <p className="dica">
            Os valores vêm dos relatórios de vendas importados em Metas e Vendas (e das compras registradas à mão).
            Tinta em litros e papel em metros, pela medida do relatório; consumíveis e peças em unidades.
          </p>
        </div>
      )}
    </Janela>
  );
}

function Legenda() {
  return (
    <div className="legenda">
      {CATEGORIAS.map((c) => (
        <span key={c.tipo} className="item-legenda">
          <span className="marca-serie" style={{ background: c.cor }} aria-hidden />
          {c.nome}
        </span>
      ))}
    </div>
  );
}

/** Colunas empilhadas por categoria, com dica ao passar o mouse. */
function BarrasEmpilhadas({ grupos }: { grupos: { chave: string; rotulo: string; valores: Record<string, number> }[] }) {
  const [focado, setFocado] = useState<string | null>(null);
  const totais = grupos.map((g) => CATEGORIAS.reduce((s, c) => s + (g.valores[c.tipo] ?? 0), 0));
  const maximo = Math.max(1, ...totais);
  const passo = escalaBonita(maximo);
  const topo = Math.ceil(maximo / passo) * passo;
  const linhas = Array.from({ length: Math.round(topo / passo) + 1 }, (_, k) => k * passo);

  const L = 1100;
  const A = 250;
  const margemEsq = 64;
  const margemBaixo = 26;
  const larguraUtil = L - margemEsq - 8;
  const alturaUtil = A - margemBaixo - 10;
  const largCol = larguraUtil / Math.max(1, grupos.length);
  const larguraBarra = Math.min(46, largCol * 0.6);
  const y = (v: number) => 10 + alturaUtil - (v / topo) * alturaUtil;
  const curto = (v: number) =>
    v >= 1_000_000 ? `${formatarNumero(v / 1_000_000, 1)} mi` : v >= 1000 ? `${formatarNumero(v / 1000, 0)} mil` : formatarNumero(v, 0);

  const g = grupos.find((x) => x.chave === focado);

  return (
    <div className="grafico-barras">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Vendas por período e categoria">
        {linhas.map((v) => (
          <g key={v}>
            <line x1={margemEsq} x2={L - 8} y1={y(v)} y2={y(v)} className="grade" />
            <text x={margemEsq - 8} y={y(v) + 4} className="eixo" textAnchor="end">
              {curto(v)}
            </text>
          </g>
        ))}
        {grupos.map((grupo, k) => {
          const x = margemEsq + k * largCol + (largCol - larguraBarra) / 2;
          let acumulado = 0;
          const segmentos = CATEGORIAS.filter((c) => (grupo.valores[c.tipo] ?? 0) > 0);
          return (
            <g
              key={grupo.chave}
              onMouseEnter={() => setFocado(grupo.chave)}
              onMouseLeave={() => setFocado(null)}
              className={focado && focado !== grupo.chave ? "apagado" : ""}
            >
              <rect x={margemEsq + k * largCol} y={0} width={largCol} height={A - margemBaixo} fill="transparent" />
              {segmentos.map((c, s) => {
                const valor = grupo.valores[c.tipo];
                const y1 = y(acumulado + valor);
                const y0 = y(acumulado);
                acumulado += valor;
                // 2px de respiro entre um segmento e o de baixo.
                const altura = Math.max(0, y0 - (s > 0 ? 2 : 0) - y1);
                const ultimo = s === segmentos.length - 1;
                return ultimo ? (
                  <path key={c.tipo} d={barraArredondada(x, y1, larguraBarra, altura, 4)} fill={c.cor} />
                ) : (
                  <rect key={c.tipo} x={x} y={y1} width={larguraBarra} height={altura} fill={c.cor} />
                );
              })}
              <text x={x + larguraBarra / 2} y={A - 8} className="eixo" textAnchor="middle">
                {grupo.rotulo}
              </text>
            </g>
          );
        })}
      </svg>
      {g && (
        <div className="dica-grafico">
          <b>{g.rotulo}</b>
          {CATEGORIAS.map((c) => (
            <div key={c.tipo} className="item-legenda">
              <span className="marca-serie" style={{ background: c.cor }} aria-hidden />
              {c.nome}: {formatarMoeda(g.valores[c.tipo] ?? 0)}
            </div>
          ))}
          <div>
            Total: <b>{formatarMoeda(CATEGORIAS.reduce((s, c) => s + (g.valores[c.tipo] ?? 0), 0))}</b>
          </div>
        </div>
      )}
    </div>
  );
}

/** Retângulo com só os cantos de cima arredondados (ponta da barra). */
function barraArredondada(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
}

function escalaBonita(maximo: number): number {
  const bruto = maximo / 5;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / potencia;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * potencia;
}
