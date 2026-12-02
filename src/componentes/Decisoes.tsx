import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link2, UserPlus } from "lucide-react";
import { listarClientes, listarPendencias, type Pendencia } from "../db/db";
import { Modal } from "./Janela";
import { useAvisos } from "./Avisos";
import {
  adicionarPendenciaNaCarteira,
  arquivadosQueCompraram,
  manterArquivado,
  manterManual,
  manuaisQueApareceram,
  reativarArquivado,
  substituirManual,
  vincularPendencia,
} from "../lib/decisoes";
import { formatarData } from "../lib/datas";
import { formatarMoeda, normalizar } from "../lib/texto";

type Aba = "nomes" | "arquivados" | "manuais";

/** Contagem das decisões em aberto (para avisos nas telas). */
export function useDecisoesPendentes() {
  return useLiveQuery(async () => {
    const [pendencias, clientes, manuais] = await Promise.all([
      listarPendencias(),
      listarClientes(),
      manuaisQueApareceram(),
    ]);
    return {
      nomes: pendencias.length,
      arquivados: arquivadosQueCompraram(clientes).length,
      manuais: manuais.length,
    };
  });
}

export function ModalDecisoes({ aoFechar, abaInicial }: { aoFechar: () => void; abaInicial?: Aba }) {
  const contagem = useDecisoesPendentes();
  const [aba, setAba] = useState<Aba>(abaInicial ?? "nomes");

  return (
    <Modal
      titulo="Conferir o relatório"
      subtitulo="O relatório é sempre o certo. Decida o que fazer com cada caso."
      aoFechar={aoFechar}
      largura={860}
      rodape={
        <>
          <span className="dica">O que ficar sem decisão continua aqui para depois.</span>
          <button onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <div className="abas">
        <button className={aba === "nomes" ? "ativa" : ""} onClick={() => setAba("nomes")}>
          Nomes sem cliente <span className="contador">{contagem?.nomes ?? "…"}</span>
        </button>
        <button className={aba === "arquivados" ? "ativa" : ""} onClick={() => setAba("arquivados")}>
          Arquivados que compraram <span className="contador">{contagem?.arquivados ?? "…"}</span>
        </button>
        <button className={aba === "manuais" ? "ativa" : ""} onClick={() => setAba("manuais")}>
          Compras à mão no relatório <span className="contador">{contagem?.manuais ?? "…"}</span>
        </button>
      </div>
      {aba === "nomes" && <AbaNomes />}
      {aba === "arquivados" && <AbaArquivados />}
      {aba === "manuais" && <AbaManuais />}
    </Modal>
  );
}

function AbaNomes() {
  const { avisar, confirmar } = useAvisos();
  const pendencias = useLiveQuery(listarPendencias);
  const clientes = useLiveQuery(listarClientes);
  const [filtro, setFiltro] = useState("");
  const [vinculando, setVinculando] = useState<string | null>(null);
  const [escolha, setEscolha] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const lista = useMemo(
    () => (pendencias ?? []).filter((p) => normalizar(p.nomeRelatorio).includes(normalizar(filtro))),
    [pendencias, filtro],
  );
  const porEmpresa = useMemo(() => new Map((clientes ?? []).map((c) => [normalizar(c.empresa), c])), [clientes]);

  async function adicionar(p: Pendencia) {
    await adicionarPendenciaNaCarteira(p);
    avisar(`${p.nomeRelatorio} foi adicionado à carteira.`);
  }

  async function vincular(p: Pendencia) {
    const c = porEmpresa.get(normalizar(escolha));
    if (!c) return avisar("Escolha um cliente da lista.", "erro");
    await vincularPendencia(p, c.id!);
    setVinculando(null);
    setEscolha("");
    avisar(`${p.nomeRelatorio} agora é ${c.empresa}. O sistema vai lembrar.`);
  }

  async function adicionarTodos() {
    const ok = await confirmar(
      "Adicionar todos",
      <>
        Adicionar os <b>{lista.length}</b> nomes {filtro && "filtrados"} como clientes novos na carteira?
      </>,
      "Adicionar todos",
      "Cancelar",
    );
    if (!ok) return;
    setOcupado(true);
    for (const p of lista) await adicionarPendenciaNaCarteira(p);
    setOcupado(false);
    avisar(`${lista.length} clientes adicionados.`);
  }

  if (!pendencias) return <p className="dica">Carregando…</p>;
  if (pendencias.length === 0) return <p className="vazio">Todos os nomes do relatório estão ligados a clientes. 👍</p>;

  return (
    <>
      <p className="dica">
        Estes nomes apareceram no relatório, mas não estão na carteira. <b>Adicionar</b> cria o cliente.{" "}
        <b>Vincular</b> serve quando é um cliente que já existe com outro nome — o sistema lembra.
      </p>
      <div className="filtros-simples">
        <input placeholder="Filtrar por nome" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        <button onClick={adicionarTodos} disabled={ocupado || lista.length === 0}>
          <UserPlus size={16} aria-hidden /> Adicionar todos ({lista.length})
        </button>
      </div>
      <datalist id="lista-clientes">
        {(clientes ?? []).map((c) => (
          <option key={c.id} value={c.empresa} />
        ))}
      </datalist>
      <div className="tabela-caixa tabela-modal">
        <table className="tabela">
          <thead>
            <tr>
              <th>Nome no relatório</th>
              <th>Cidade/UF</th>
              <th>Última compra</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lista.slice(0, 300).map((p) => (
              <tr key={p.nomeRelatorio}>
                <td>
                  <b>{p.nomeRelatorio}</b>
                </td>
                <td>{[p.cidade, p.uf].filter(Boolean).join("/") || "—"}</td>
                <td>{formatarData(p.ultimaCompra)}</td>
                <td>{formatarMoeda(p.total)}</td>
                <td>
                  {vinculando === p.nomeRelatorio ? (
                    <div className="acoes">
                      <input
                        list="lista-clientes"
                        placeholder="Digite o cliente"
                        value={escolha}
                        onChange={(e) => setEscolha(e.target.value)}
                        autoFocus
                        style={{ width: 200 }}
                      />
                      <button className="primario" onClick={() => vincular(p)}>
                        Vincular
                      </button>
                      <button onClick={() => setVinculando(null)}>Cancelar</button>
                    </div>
                  ) : (
                    <div className="acoes">
                      <button onClick={() => adicionar(p)} disabled={ocupado}>
                        <UserPlus size={15} aria-hidden /> Adicionar
                      </button>
                      <button
                        onClick={() => {
                          setVinculando(p.nomeRelatorio);
                          setEscolha("");
                        }}
                        disabled={ocupado}
                      >
                        <Link2 size={15} aria-hidden /> Vincular
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lista.length > 300 && <p className="dica">Mostrando 300 de {lista.length}. Use o filtro para achar os outros.</p>}
    </>
  );
}

function AbaArquivados() {
  const { avisar } = useAvisos();
  const clientes = useLiveQuery(listarClientes);
  if (!clientes) return <p className="dica">Carregando…</p>;
  const lista = arquivadosQueCompraram(clientes);
  if (lista.length === 0) return <p className="vazio">Nenhum cliente arquivado comprou de novo.</p>;
  return (
    <>
      <p className="dica">Estes clientes estavam arquivados, mas compraram de novo. Eles voltam a ser ativos?</p>
      <div className="lista-alerta">
        {lista.map((c) => (
          <div key={c.id} className="linha-decisao">
            <div>
              <b>{c.empresa}</b> · comprou em {formatarData(c.ultimaCompra)}
            </div>
            <div className="acoes">
              <button
                className="primario"
                onClick={async () => {
                  await reativarArquivado(c.id!);
                  avisar(`${c.empresa} voltou para a carteira.`);
                }}
              >
                Voltar para a carteira
              </button>
              <button onClick={() => manterArquivado(c)}>Manter arquivado</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function AbaManuais() {
  const { avisar } = useAvisos();
  const lista = useLiveQuery(manuaisQueApareceram);
  const clientes = useLiveQuery(listarClientes);
  if (!lista || !clientes) return <p className="dica">Carregando…</p>;
  if (lista.length === 0) return <p className="vazio">Nenhuma compra registrada à mão apareceu no relatório.</p>;
  const nome = (id: number | null) => clientes.find((c) => c.id === id)?.empresa ?? "—";
  return (
    <>
      <p className="dica">
        Estas compras foram registradas à mão e o relatório trouxe compras do mesmo cliente na mesma data ou depois.
        Para não contar duas vezes na meta, troque pela do relatório.
      </p>
      <div className="lista-alerta">
        {lista.map(({ manual, doRelatorio }) => (
          <div key={manual.id} className="linha-decisao">
            <div>
              <b>{nome(manual.clienteId)}</b>
              <div className="dica">
                À mão: {formatarData(manual.data)} · {manual.tipo} · {formatarMoeda(manual.total)}
                <br />
                No relatório: {doRelatorio.length} {doRelatorio.length === 1 ? "linha" : "linhas"} a partir de{" "}
                {formatarData(doRelatorio[doRelatorio.length - 1].data)} ·{" "}
                {formatarMoeda(doRelatorio.reduce((s, v) => s + v.total, 0))}
              </div>
            </div>
            <div className="acoes">
              <button
                className="primario"
                onClick={async () => {
                  await substituirManual(manual);
                  avisar("Compra à mão trocada pela do relatório.");
                }}
              >
                Usar a do relatório
              </button>
              <button onClick={() => manterManual(manual)}>Manter as duas</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
