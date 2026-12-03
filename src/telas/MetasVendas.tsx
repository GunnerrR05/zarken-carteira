import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, CalendarRange, FileDown, History, ListOrdered, FileText, Hand, Pencil, Target, Trash2, TrendingUp, Upload, Wallet } from "lucide-react";
import {
  listarClientes,
  listarImportacoes,
  listarMetas,
  listarTodasVendas,
  listarVendasPeriodo,
  obterMeta,
  salvarMeta,
  type Venda,
  excluirImportacao,
  type Importacao,
  apagarComprasManuais,
  editarCompraManual,
  listarVendasManuais,
} from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { CATEGORIAS_COMPRA } from "../lib/acoes";
import { useAvisos } from "../componentes/Avisos";
import { ModalDecisoes, useDecisoesPendentes } from "../componentes/Decisoes";
import { importarRelatorio, type ResultadoRelatorio } from "../lib/importarRelatorio";
import { cicloAnterior, cicloDaData, cicloPorId, diasRestantes, type CicloMeta } from "../lib/regras";
import { diasEntre, formatarData, formatarDiaMes, hoje } from "../lib/datas";
import { exportarExcel } from "../lib/excel";
import { formatarMoeda, formatarNumero, lerValor } from "../lib/texto";
import { barraProgresso, cartoes, COR_VERDE, COR_VERMELHA, nota, novoPdf, salvarPdf, secao } from "../lib/pdf";

function ultimosCiclos(qtd: number): CicloMeta[] {
  const lista: CicloMeta[] = [];
  let c = cicloDaData(hoje());
  for (let i = 0; i < qtd; i++) {
    lista.push(c);
    c = cicloAnterior(c);
  }
  return lista;
}

type SituacaoMeta = { texto: string; cor: string };

function situacaoDaMeta(ciclo: CicloMeta, meta: number, vendido: number, dia = hoje()): SituacaoMeta {
  if (!meta) return { texto: "Sem meta definida", cor: "pilula-cinza" };
  if (vendido >= meta) return { texto: "Meta batida!", cor: "pilula-verde" };
  if (dia < ciclo.inicio) return { texto: "Ainda não começou", cor: "pilula-cinza" };
  if (dia > ciclo.fim) return { texto: "Meta não batida", cor: "pilula-vermelha" };
  const totalDias = diasEntre(ciclo.inicio, ciclo.fim) + 1;
  const decorridos = diasEntre(ciclo.inicio, dia) + 1;
  const esperado = (meta * decorridos) / totalDias;
  return vendido >= esperado
    ? { texto: "No ritmo", cor: "pilula-verde" }
    : { texto: "Abaixo do ritmo", cor: "pilula-laranja" };
}

export function MetasVendas() {
  const { avisar, confirmar } = useAvisos();
  const [excluindo, setExcluindo] = useState<number | null>(null);
  const ciclos = useMemo(() => ultimosCiclos(13), []);
  const [cicloId, setCicloId] = useState(ciclos[0].id);
  const ciclo = cicloPorId(cicloId);

  const meta = useLiveQuery(() => obterMeta(cicloId), [cicloId]);
  const vendas = useLiveQuery(() => listarVendasPeriodo(ciclo.inicio, ciclo.fim), [cicloId]);
  const importacoes = useLiveQuery(listarImportacoes);
  const decisoes = useDecisoesPendentes();

  const [metaTexto, setMetaTexto] = useState("");
  useEffect(() => {
    setMetaTexto(meta ? meta.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "");
  }, [meta, cicloId]);

  const [progresso, setProgresso] = useState<{ etapa: string; feito: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<ResultadoRelatorio | null>(null);
  const [modal, setModal] = useState<"decisoes" | "vendas" | "historico" | "manuais" | null>(null);

  const vendido = (vendas ?? []).reduce((s, v) => s + v.total, 0);
  const provisorio = (vendas ?? []).filter((v) => v.manual).reduce((s, v) => s + v.total, 0);
  const valorMeta = meta ?? 0;
  const falta = Math.max(0, valorMeta - vendido);
  const restantes = diasRestantes(ciclo);
  const porDia = restantes > 0 ? falta / restantes : 0;
  const pct = valorMeta ? Math.round((vendido / valorMeta) * 100) : 0;
  const situacao = situacaoDaMeta(ciclo, valorMeta, vendido);
  const totalDecisoes = decisoes ? decisoes.nomes + decisoes.arquivados : 0;

  async function salvar() {
    const v = lerValor(metaTexto);
    if (v === null || v <= 0) return avisar("Digite o valor da meta.", "erro");
    await salvarMeta(cicloId, v);
    avisar(`Meta de ${ciclo.nome} salva.`);
  }

  async function importar(arquivo: File | undefined) {
    if (!arquivo) return;
    setProgresso({ etapa: "Começando", feito: 0, total: 1 });
    try {
      // Deixa a tela mostrar o progresso antes do trabalho pesado.
      await new Promise((r) => setTimeout(r, 50));
      const r = await importarRelatorio(arquivo, (etapa, feito, total) => setProgresso({ etapa, feito, total }));
      setResultado(r);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível importar o relatório.", "erro");
    } finally {
      setProgresso(null);
    }
  }

  async function excluirRelatorio(i: Importacao) {
    const ok = await confirmar(
      "Excluir relatório",
      <>
        <p style={{ marginTop: 0 }}>
          Excluir o relatório <b>{i.arquivo}</b> ({formatarData(i.periodoInicio)} a {formatarData(i.periodoFim)})?{" "}
          <b>Isso não pode ser desfeito.</b>
        </p>
        <ul className="passos">
          <li>
            As <b>{i.linhasNovas.toLocaleString("pt-BR")}</b> linhas que ele trouxe ({formatarMoeda(i.valorNovo)}) saem da
            meta, do histórico e do Dashboard.
          </li>
          <li>A última compra dos clientes é recalculada com as vendas que sobrarem.</li>
          <li>Depois, se quiser, é só importar o arquivo de novo.</li>
        </ul>
        <p className="dica">
          O registro de 90 dias que uma compra desse relatório renovou não volta atrás. Compras registradas à mão não
          são apagadas.
        </p>
      </>,
      "Excluir relatório",
      "Cancelar",
      true,
    );
    if (!ok) return;
    setExcluindo(i.id!);
    try {
      const r = await excluirImportacao(i.id!);
      avisar(
        `Relatório excluído: ${r.vendasRemovidas.toLocaleString("pt-BR")} linhas removidas` +
          (r.clientesRecalculados ? `, última compra recalculada em ${r.clientesRecalculados} clientes.` : "."),
      );
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível excluir o relatório.", "erro");
    } finally {
      setExcluindo(null);
    }
  }

  const [gerandoPdf, setGerandoPdf] = useState(false);

  async function exportarPdf() {
    setGerandoPdf(true);
    try {
      const [clientes, metas, todas] = await Promise.all([listarClientes(), listarMetas(), listarTodasVendas()]);
      const nome = new Map(clientes.map((c) => [c.id!, c.empresa]));
      const lista = vendas ?? [];
      const pdf = await novoPdf(
        `Metas e Vendas · ${ciclo.nome}`,
        `Ciclo de ${formatarData(ciclo.inicio)} a ${formatarData(ciclo.fim)}`,
        `Situação: ${situacao.texto} · ${restantes} ${restantes === 1 ? "dia restante" : "dias restantes"} (contando hoje)`,
      );
      cartoes(pdf, [
        { rotulo: "Meta", valor: valorMeta ? formatarMoeda(valorMeta) : "Sem meta" },
        {
          rotulo: "Vendido até agora",
          valor: formatarMoeda(vendido),
          detalhe: provisorio ? `inclui ${formatarMoeda(provisorio)} à mão` : undefined,
          cor: COR_VERDE,
        },
        { rotulo: "Falta", valor: valorMeta ? formatarMoeda(falta) : "—", cor: falta > 0 ? COR_VERMELHA : COR_VERDE },
        {
          rotulo: "Preciso vender por dia",
          valor: valorMeta && restantes ? formatarMoeda(porDia) : "—",
          detalhe: `${restantes} ${restantes === 1 ? "dia restante" : "dias restantes"}`,
        },
      ]);
      barraProgresso(pdf, valorMeta ? vendido / valorMeta : 0, `${pct}% da meta · Situação: ${situacao.texto}`);

      // Vendas do mês por tipo
      const porTipo = new Map<string, { linhas: number; unidades: number; valor: number }>();
      for (const v of lista) {
        const t = porTipo.get(v.tipo) ?? { linhas: 0, unidades: 0, valor: 0 };
        t.linhas++;
        t.unidades += v.quantidade || 0;
        t.valor += v.total;
        porTipo.set(v.tipo, t);
      }
      secao(pdf, "Vendas do mês por tipo");
      pdf.tabela({
        cabecalho: ["Tipo", "Linhas", "Unidades", "Valor", "% do vendido"],
        linhas: [...porTipo.entries()]
          .sort((a, b) => b[1].valor - a[1].valor)
          .map(([tipo, t]) => [
            tipo,
            formatarNumero(t.linhas, 0),
            formatarNumero(t.unidades, 0),
            formatarMoeda(t.valor),
            vendido ? `${formatarNumero((t.valor / vendido) * 100, 1)}%` : "—",
          ]),
        rodape: ["Total", formatarNumero(lista.length, 0), formatarNumero(lista.reduce((s, v) => s + (v.quantidade || 0), 0), 0), formatarMoeda(vendido), "100%"],
        direita: [1, 2, 3, 4],
      });

      // Quem mais comprou no mês
      const porCliente = new Map<string, number>();
      for (const v of lista) {
        const n = (v.clienteId && nome.get(v.clienteId)) || v.nomeRelatorio;
        porCliente.set(n, (porCliente.get(n) ?? 0) + v.total);
      }
      secao(pdf, "Clientes que mais compraram no mês (10 maiores)");
      pdf.tabela({
        cabecalho: ["#", "Cliente", "Valor"],
        linhas: [...porCliente.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([n, valor], k) => [String(k + 1), n, formatarMoeda(valor)]),
        direita: [2],
        larguras: { 0: 10 },
      });

      secao(pdf, "Relatórios importados");
      pdf.tabela({
        cabecalho: ["Importado em", "Período do relatório", "Arquivo", "Linhas novas", "Repetidas", "Valor somado"],
        linhas: (importacoes ?? []).map((i) => [
          `${formatarData(i.importadoEm.slice(0, 10))} ${i.importadoEm.slice(11)}`,
          `${formatarData(i.periodoInicio)} a ${formatarData(i.periodoFim)}`,
          i.arquivo,
          i.linhasNovas.toLocaleString("pt-BR"),
          i.linhasRepetidas.toLocaleString("pt-BR"),
          formatarMoeda(i.valorNovo),
        ]),
        direita: [3, 4, 5],
      });

      // Histórico de metas (todos os ciclos com meta ou com venda)
      const vendidoPorCiclo = new Map<string, number>();
      for (const v of todas) {
        const id = cicloDaData(v.data).id;
        vendidoPorCiclo.set(id, (vendidoPorCiclo.get(id) ?? 0) + v.total);
      }
      const metaDe = new Map(metas.map((m) => [m.ciclo, m.valor]));
      const ids = [...new Set([...metaDe.keys(), ...vendidoPorCiclo.keys()])].sort().reverse();
      secao(pdf, "Histórico de metas");
      pdf.tabela({
        cabecalho: ["Mês", "Meta", "Vendido", "% da meta", "Situação"],
        linhas: ids.map((id) => {
          const c = cicloPorId(id);
          const m = metaDe.get(id) ?? 0;
          const v = vendidoPorCiclo.get(id) ?? 0;
          return [c.nome, m ? formatarMoeda(m) : "—", formatarMoeda(v), m ? `${Math.round((v / m) * 100)}%` : "—", situacaoDaMeta(c, m, v).texto];
        }),
        direita: [1, 2, 3],
      });
      nota(
        pdf,
        "Vendido = soma do TOTAL LIQUIDO das linhas do relatório com emissão da NF dentro do ciclo (dia 24 ao dia 23), mais as compras registradas à mão (provisórias). Linhas repetidas entre relatórios não somam de novo.",
      );
      salvarPdf(pdf, `metas-e-vendas-${cicloId}.pdf`);
      avisar("PDF de Metas e Vendas gerado (pasta Downloads).");
    } catch (e) {
      avisar(e instanceof Error ? `Não foi possível gerar o PDF: ${e.message}` : "Não foi possível gerar o PDF.", "erro");
    } finally {
      setGerandoPdf(false);
    }
  }

  async function exportar() {
    const clientes = await listarClientes();
    const nome = new Map(clientes.map((c) => [c.id!, c.empresa]));
    exportarExcel(
      `vendas-${cicloId}.xlsx`,
      `Vendas ${ciclo.nome}`.replace("/", "-"),
      (vendas ?? [])
        .sort((a, b) => a.data.localeCompare(b.data))
        .map((v) => ({
          Data: formatarData(v.data),
          Cliente: (v.clienteId && nome.get(v.clienteId)) || v.nomeRelatorio,
          "Nome no relatório": v.nomeRelatorio,
          Tipo: v.tipo,
          Descrição: v.descricao,
          Quantidade: v.quantidade,
          Valor: v.total,
          Origem: v.manual ? "Registrada à mão" : "Relatório",
        })),
    );
  }

  return (
    <Janela
      titulo="Metas e Vendas"
      resumo={`Ciclo de ${formatarData(ciclo.inicio)} a ${formatarData(ciclo.fim)}`}
      acoes={
        <>
          <label className={`botao-arquivo ${progresso ? "desativado" : ""}`}>
            <Upload size={16} aria-hidden /> Importar Relatório de Vendas
            <input
              type="file"
              accept=".xlsx,.xls"
              disabled={!!progresso}
              onChange={(e) => {
                importar(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button onClick={() => setModal("vendas")}>
            <ListOrdered size={16} aria-hidden /> Ver Vendas do Mês
          </button>
          <button onClick={() => setModal("manuais")}>
            <Hand size={16} aria-hidden /> Compras à mão
          </button>
          <button onClick={() => setModal("historico")}>
            <History size={16} aria-hidden /> Histórico de Metas
          </button>
          <button onClick={exportarPdf} disabled={gerandoPdf || !vendas}>
            <FileText size={16} aria-hidden /> {gerandoPdf ? "Gerando PDF…" : "Exportar PDF"}
          </button>
          <button onClick={exportar}>
            <FileDown size={16} aria-hidden /> Exportar Excel
          </button>
        </>
      }
    >
      {totalDecisoes > 0 && (
        <div className="faixa-alerta">
          <AlertTriangle size={18} aria-hidden />
          <span>
            O relatório trouxe {totalDecisoes} {totalDecisoes === 1 ? "caso" : "casos"} para você decidir
            {decisoes!.nomes > 0 &&
              ` · ${decisoes!.nomes} ${decisoes!.nomes === 1 ? "nome sem cliente" : "nomes sem cliente"}`}
            {decisoes!.arquivados > 0 &&
              ` · ${decisoes!.arquivados} ${
                decisoes!.arquivados === 1 ? "arquivado que comprou" : "arquivados que compraram"
              }`}
          </span>
          <button className="primario" onClick={() => setModal("decisoes")}>
            Conferir agora
          </button>
        </div>
      )}

      <section className="bloco-meta">
        <div className="meta-escolha">
          <label className="campo">
            <span>Mês</span>
            <select value={cicloId} onChange={(e) => setCicloId(e.target.value)}>
              {ciclos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} ({formatarDiaMes(c.inicio)} a {formatarDiaMes(c.fim)})
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Meta (R$)</span>
            <input
              value={metaTexto}
              onChange={(e) => setMetaTexto(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && salvar()}
              placeholder="0,00"
              inputMode="decimal"
            />
          </label>
          <button className="primario" onClick={salvar}>
            Salvar meta
          </button>
        </div>

        <h2 className="titulo-secao">Andamento do mês</h2>
        <div className="indicadores">
          <Valor rotulo="Meta" valor={valorMeta ? formatarMoeda(valorMeta) : "—"} icone={<Target size={20} />} />
          <Valor
            rotulo="Vendido até agora"
            valor={formatarMoeda(vendido)}
            detalhe={provisorio ? `inclui ${formatarMoeda(provisorio)} registrados à mão` : undefined}
            icone={<Wallet size={20} />}
            cor="verde"
          />
          <Valor
            rotulo="Falta"
            valor={valorMeta ? formatarMoeda(falta) : "—"}
            icone={<TrendingUp size={20} />}
            cor={falta > 0 ? "vermelho" : "verde"}
          />
          <Valor
            rotulo="Preciso vender por dia"
            valor={valorMeta && restantes ? formatarMoeda(porDia) : "—"}
            detalhe={`${restantes} ${restantes === 1 ? "dia restante" : "dias restantes"} (contando hoje)`}
            icone={<CalendarRange size={20} />}
          />
        </div>

        <div className="progresso-meta">
          <div className="barra">
            <div className="barra-cheia" style={{ width: `${Math.min(100, pct)}%` }} />
          </div>
          <div className="progresso-legenda">
            <span>
              <b>{pct}%</b> da meta · {restantes} {restantes === 1 ? "dia restante" : "dias restantes"}
            </span>
            <span>
              Situação: <span className={`pilula ${situacao.cor}`}>{situacao.texto}</span>
            </span>
          </div>
        </div>
      </section>

      <section className="secao-flex">
        <h2 className="titulo-secao">Relatórios importados</h2>
        <div className="tabela-caixa">
          <table className="tabela">
            <thead>
              <tr>
                <th>Importado em</th>
                <th>Período do relatório</th>
                <th>Arquivo</th>
                <th>Linhas novas</th>
                <th>Repetidas (ignoradas)</th>
                <th>Valor somado</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {(importacoes ?? []).map((i) => (
                <tr key={i.id}>
                  <td>
                    {formatarData(i.importadoEm.slice(0, 10))} {i.importadoEm.slice(11)}
                  </td>
                  <td>
                    {formatarData(i.periodoInicio)} a {formatarData(i.periodoFim)}
                  </td>
                  <td>{i.arquivo}</td>
                  <td>{i.linhasNovas.toLocaleString("pt-BR")}</td>
                  <td>{i.linhasRepetidas.toLocaleString("pt-BR")}</td>
                  <td>{formatarMoeda(i.valorNovo)}</td>
                  <td>
                    <button
                      className="perigo botao-icone"
                      onClick={() => excluirRelatorio(i)}
                      disabled={excluindo !== null || !!progresso}
                      title="Excluir este relatório"
                    >
                      <Trash2 size={15} aria-hidden /> {excluindo === i.id ? "Excluindo…" : "Excluir"}
                    </button>
                  </td>
                </tr>
              ))}
              {importacoes?.length === 0 && (
                <tr>
                  <td colSpan={7} className="vazio">
                    Nenhum relatório importado ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="dica">Linha que já foi importada não é somada de novo, mesmo se o relatório repetir o período.</p>
      </section>

      {excluindo !== null && (
        <div className="modal-fundo">
          <div className="modal" style={{ width: 420 }}>
            <h2>Excluindo relatório…</h2>
            <p>Tirando as vendas e recalculando os clientes. Não feche o app.</p>
            <div className="barra">
              <div className="barra-cheia barra-andando" />
            </div>
          </div>
        </div>
      )}

      {progresso && (
        <div className="modal-fundo">
          <div className="modal" style={{ width: 420 }}>
            <h2>Importando relatório…</h2>
            <p>{progresso.etapa}</p>
            <div className="barra">
              <div
                className="barra-cheia"
                style={{ width: `${progresso.total ? Math.round((progresso.feito / progresso.total) * 100) : 0}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {resultado && (
        <Modal
          titulo="Relatório importado"
          subtitulo={resultado.importacao.arquivo}
          aoFechar={() => setResultado(null)}
          rodape={
            <>
              <span />
              <div className="acoes">
                {totalDecisoes > 0 && (
                  <button
                    className="primario"
                    onClick={() => {
                      setResultado(null);
                      setModal("decisoes");
                    }}
                  >
                    Conferir casos ({totalDecisoes})
                  </button>
                )}
                <button onClick={() => setResultado(null)}>Fechar</button>
              </div>
            </>
          }
        >
          <div className="resultado">
            <div>
              Período: <b>{formatarData(resultado.importacao.periodoInicio)}</b> a{" "}
              <b>{formatarData(resultado.importacao.periodoFim)}</b>
            </div>
            <div>
              <b>{resultado.importacao.linhasNovas.toLocaleString("pt-BR")}</b> linhas novas, somando{" "}
              <b>{formatarMoeda(resultado.importacao.valorNovo)}</b>
            </div>
            <div>
              <b>{resultado.importacao.linhasRepetidas.toLocaleString("pt-BR")}</b> linhas repetidas (já estavam
              importadas, não somaram de novo)
            </div>
            <div>
              <b>{resultado.clientesAtualizados}</b> clientes da carteira com compra nova
            </div>
            {resultado.manuaisSubstituidas.length > 0 && (
              <div>
                <b>{resultado.manuaisSubstituidas.length}</b>{" "}
                {resultado.manuaisSubstituidas.length === 1
                  ? "compra registrada à mão foi trocada pela do relatório"
                  : "compras registradas à mão foram trocadas pelas do relatório"}{" "}
                (não somam duas vezes):
                <ul className="lista-nomes">
                  {resultado.manuaisSubstituidas.map((m, k) => (
                    <li key={k}>
                      {m.cliente} · {formatarData(m.data)} · {formatarMoeda(m.total)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {resultado.pendenciasNovas > 0 && (
              <div>
                <b>{resultado.pendenciasNovas}</b> nomes do relatório não estão na carteira
              </div>
            )}
            {resultado.linhasSemData > 0 && (
              <div className="dica">{resultado.linhasSemData} linhas sem data ou sem cliente foram puladas.</div>
            )}
          </div>
        </Modal>
      )}

      {modal === "decisoes" && <ModalDecisoes aoFechar={() => setModal(null)} />}
      {modal === "vendas" && <ModalVendas ciclo={ciclo} vendas={vendas ?? []} aoFechar={() => setModal(null)} />}
      {modal === "historico" && <ModalHistorico aoFechar={() => setModal(null)} />}
      {modal === "manuais" && <ModalComprasManuais aoFechar={() => setModal(null)} />}
    </Janela>
  );
}

function Valor({
  rotulo,
  valor,
  icone,
  cor,
  detalhe,
}: {
  rotulo: string;
  valor: string;
  icone: React.ReactNode;
  cor?: "verde" | "vermelho";
  detalhe?: string;
}) {
  return (
    <div className={`indicador ${cor ? `indicador-${cor}` : ""}`}>
      <div className="indicador-icone">{icone}</div>
      <div>
        <div className="numero numero-dinheiro">{valor}</div>
        <div className="rotulo">{rotulo}</div>
        {detalhe && <div className="detalhe">{detalhe}</div>}
      </div>
    </div>
  );
}

function ModalVendas({ ciclo, vendas, aoFechar }: { ciclo: CicloMeta; vendas: Venda[]; aoFechar: () => void }) {
  const clientes = useLiveQuery(listarClientes);
  const nome = new Map((clientes ?? []).map((c) => [c.id!, c.empresa]));
  const porTipo = new Map<string, number>();
  for (const v of vendas) porTipo.set(v.tipo, (porTipo.get(v.tipo) ?? 0) + v.total);
  const ordenadas = [...vendas].sort((a, b) => b.data.localeCompare(a.data));
  return (
    <Modal
      titulo={`Vendas de ${ciclo.nome}`}
      subtitulo={`${formatarData(ciclo.inicio)} a ${formatarData(ciclo.fim)} · ${vendas.length} linhas`}
      aoFechar={aoFechar}
      largura={900}
      rodape={
        <>
          <span />
          <button onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <div className="resumo-tipos">
        {[...porTipo.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([tipo, total]) => (
            <span key={tipo} className="pilula pilula-azul">
              {tipo}: {formatarMoeda(total)}
            </span>
          ))}
      </div>
      <div className="tabela-caixa tabela-modal">
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th>Cliente</th>
              <th>Tipo</th>
              <th>Descrição</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            {ordenadas.slice(0, 1000).map((v) => (
              <tr key={v.id}>
                <td>{formatarData(v.data)}</td>
                <td>
                  {(v.clienteId && nome.get(v.clienteId)) || v.nomeRelatorio}
                  {v.manual ? <span className="etiqueta">à mão</span> : null}
                  {!v.clienteId && <span className="etiqueta">sem cliente</span>}
                </td>
                <td>{v.tipo}</td>
                <td className="celula-longa">{v.descricao}</td>
                <td>{formatarMoeda(v.total)}</td>
              </tr>
            ))}
            {vendas.length === 0 && (
              <tr>
                <td colSpan={5} className="vazio">
                  Nenhuma venda neste mês.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {vendas.length > 1000 && <p className="dica">Mostrando as 1.000 mais recentes. Use Exportar Excel para ver todas.</p>}
    </Modal>
  );
}

/** Compras registradas à mão: ver e apagar (ex.: valor digitado errado). */
function ModalComprasManuais({ aoFechar }: { aoFechar: () => void }) {
  const { avisar, confirmar } = useAvisos();
  const dados = useLiveQuery(async () => {
    const [manuais, clientes] = await Promise.all([listarVendasManuais(), listarClientes()]);
    return { manuais: manuais.sort((a, b) => b.data.localeCompare(a.data)), nomes: new Map(clientes.map((c) => [c.id!, c.empresa])) };
  });
  const lista = dados?.manuais ?? [];
  const total = lista.reduce((s, v) => s + v.total, 0);
  const nome = (v: Venda) => (v.clienteId && dados?.nomes.get(v.clienteId)) || v.nomeRelatorio;
  const [editando, setEditando] = useState<Venda | null>(null);

  async function apagar(itens: Venda[]) {
    const varias = itens.length > 1;
    const ok = await confirmar(
      varias ? "Apagar todas as compras à mão" : "Apagar compra à mão",
      <>
        {varias ? (
          <p style={{ marginTop: 0 }}>
            Apagar as <b>{itens.length}</b> compras registradas à mão ({formatarMoeda(itens.reduce((s, v) => s + v.total, 0))})?
          </p>
        ) : (
          <p style={{ marginTop: 0 }}>
            Apagar a compra de <b>{nome(itens[0])}</b> em {formatarData(itens[0].data)} ({formatarMoeda(itens[0].total)})?
          </p>
        )}
        <p className="dica">
          Sai da meta e do histórico do cliente. As vendas dos relatórios não são mexidas. Isso não pode ser desfeito.
        </p>
      </>,
      varias ? "Apagar todas" : "Apagar",
      "Cancelar",
      true,
    );
    if (!ok) return;
    const n = await apagarComprasManuais(itens.map((v) => v.id!));
    avisar(n === 1 ? "Compra à mão apagada." : `${n} compras à mão apagadas.`);
  }

  return (
    <Modal
      titulo="Compras registradas à mão"
      subtitulo="Contam na meta até o relatório do período chegar. Apague aqui as que foram digitadas errado."
      aoFechar={aoFechar}
      largura={820}
      rodape={
        <>
          <span className="dica">
            {lista.length} {lista.length === 1 ? "compra" : "compras"} · {formatarMoeda(total)}
          </span>
          <div className="acoes">
            {lista.length > 1 && (
              <button className="perigo" onClick={() => apagar(lista)}>
                <Trash2 size={15} aria-hidden /> Apagar todas
              </button>
            )}
            <button onClick={aoFechar}>Fechar</button>
          </div>
        </>
      }
    >
      <div className="tabela-caixa tabela-modal">
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th>Cliente</th>
              <th>Categoria</th>
              <th>O que comprou</th>
              <th>Valor</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {lista.map((v) => (
              <tr key={v.id}>
                <td>{formatarData(v.data)}</td>
                <td>
                  <b>{nome(v)}</b>
                </td>
                <td>{v.tipo}</td>
                <td className="celula-longa">{v.descricao}</td>
                <td className="num">{formatarMoeda(v.total)}</td>
                <td>
                  <div className="acoes">
                    <button className="botao-icone" onClick={() => setEditando(v)}>
                      <Pencil size={14} aria-hidden /> Editar
                    </button>
                    <button className="perigo botao-icone" onClick={() => apagar([v])}>
                      <Trash2 size={14} aria-hidden /> Apagar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {dados && lista.length === 0 && (
              <tr>
                <td colSpan={6} className="vazio">
                  Nenhuma compra registrada à mão contando na meta.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editando && <ModalEditarCompra venda={editando} cliente={nome(editando)} aoFechar={() => setEditando(null)} />}
    </Modal>
  );
}

/** Corrigir uma compra registrada à mão (valor, data, categoria, o que comprou). */
function ModalEditarCompra({ venda, cliente, aoFechar }: { venda: Venda; cliente: string; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const [data, setData] = useState(venda.data);
  const [valor, setValor] = useState(venda.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
  const [tipo, setTipo] = useState(venda.tipo);
  const [descricao, setDescricao] = useState(venda.descricao === "Compra registrada à mão" ? "" : venda.descricao);

  async function salvar() {
    const total = lerValor(valor);
    if (!data) return avisar("Informe a data da compra.", "erro");
    if (data > hoje()) return avisar("A data da compra não pode ser no futuro.", "erro");
    if (total === null || total <= 0) return avisar("Informe o valor da compra.", "erro");
    await editarCompraManual(venda.id!, { data, total, tipo, descricao: descricao.trim() || "Compra registrada à mão" });
    avisar("Compra corrigida.");
    aoFechar();
  }

  return (
    <Modal
      titulo={`Editar compra · ${cliente}`}
      subtitulo={`Registrada à mão · antes: ${formatarData(venda.data)} · ${formatarMoeda(venda.total)}`}
      aoFechar={aoFechar}
      largura={520}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar alterações
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Data da compra">
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value)} />
        </Campo>
        <Campo rotulo="Valor (R$)">
          <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" autoFocus />
        </Campo>
        <Campo rotulo="Categoria">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {[...new Set([...CATEGORIAS_COMPRA, venda.tipo])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="O que comprou (opcional)">
          <input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </Campo>
      </div>
    </Modal>
  );
}

function ModalHistorico({ aoFechar }: { aoFechar: () => void }) {
  const dados = useLiveQuery(async () => {
    const [metas, vendas] = await Promise.all([listarMetas(), listarTodasVendas()]);
    const porCiclo = new Map<string, number>();
    for (const v of vendas) {
      const id = cicloDaData(v.data).id;
      porCiclo.set(id, (porCiclo.get(id) ?? 0) + v.total);
    }
    const ids = new Set([...metas.map((m) => m.ciclo), ...porCiclo.keys()]);
    const metaDe = new Map(metas.map((m) => [m.ciclo, m.valor]));
    return [...ids]
      .sort()
      .reverse()
      .map((id) => ({ ciclo: cicloPorId(id), meta: metaDe.get(id) ?? 0, vendido: porCiclo.get(id) ?? 0 }));
  });

  return (
    <Modal
      titulo="Histórico de Metas"
      aoFechar={aoFechar}
      largura={720}
      rodape={
        <>
          <span />
          <button onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      {!dados ? (
        <p className="dica">Somando as vendas…</p>
      ) : (
        <div className="tabela-caixa tabela-modal">
          <table className="tabela">
            <thead>
              <tr>
                <th>Mês</th>
                <th>Meta</th>
                <th>Vendido</th>
                <th>% da meta</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {dados.map(({ ciclo, meta, vendido }) => {
                const s = situacaoDaMeta(ciclo, meta, vendido);
                return (
                  <tr key={ciclo.id}>
                    <td>
                      <b>{ciclo.nome}</b>
                    </td>
                    <td>{meta ? formatarMoeda(meta) : "—"}</td>
                    <td>{formatarMoeda(vendido)}</td>
                    <td>{meta ? `${Math.round((vendido / meta) * 100)}%` : "—"}</td>
                    <td>
                      <span className={`pilula ${s.cor}`}>{s.texto}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
