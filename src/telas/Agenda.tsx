import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, CalendarPlus, Check, ChevronLeft, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import {
  excluirCompromisso,
  listarClientes,
  listarCompromissos,
  salvarCompromisso,
  type Compromisso,
  type StatusCompromisso,
} from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { deISO, formatarData, hoje, nomeDiaSemana, nomeMes, paraISO } from "../lib/datas";
import { normalizar } from "../lib/texto";

export const LEMBRETES: { valor: number | null; nome: string }[] = [
  { valor: null, nome: "Sem lembrete" },
  { valor: 0, nome: "Na hora" },
  { valor: 15, nome: "15 minutos antes" },
  { valor: 60, nome: "1 hora antes" },
  { valor: 1440, nome: "1 dia antes" },
];

const COR: Record<StatusCompromisso, string> = {
  Agendado: "pilula-azul",
  Concluído: "pilula-verde",
  Cancelado: "pilula-cinza",
};

/** Os 42 dias (6 semanas, começando na segunda) que aparecem no calendário do mês. */
function diasDoCalendario(ano: number, mes: number): string[] {
  const primeiro = new Date(ano, mes, 1);
  const recuo = (primeiro.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, k) => paraISO(new Date(ano, mes, 1 - recuo + k)));
}

export function Agenda() {
  const { avisar, confirmar } = useAvisos();
  const agora = deISO(hoje());
  const [ano, setAno] = useState(agora.getFullYear());
  const [mes, setMes] = useState(agora.getMonth());
  const [diaSel, setDiaSel] = useState(hoje());
  const [editando, setEditando] = useState<Compromisso | null>(null);

  const dias = useMemo(() => diasDoCalendario(ano, mes), [ano, mes]);
  const dados = useLiveQuery(async () => {
    const [compromissos, clientes] = await Promise.all([listarCompromissos(dias[0], dias[41]), listarClientes()]);
    return { compromissos, nomes: new Map(clientes.map((c) => [c.id!, c.empresa])) };
  }, [dias]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Compromisso[]>();
    for (const c of dados?.compromissos ?? []) mapa.set(c.data, [...(mapa.get(c.data) ?? []), c]);
    return mapa;
  }, [dados]);

  const doDia = porDia.get(diaSel) ?? [];

  function mudarMes(delta: number) {
    const d = new Date(ano, mes + delta, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth());
  }

  async function mudarStatus(c: Compromisso, status: StatusCompromisso) {
    await salvarCompromisso({ ...c, status });
    avisar(`Compromisso ${status === "Concluído" ? "concluído" : status === "Cancelado" ? "cancelado" : "reaberto"}.`);
  }

  async function excluir(c: Compromisso) {
    if (await confirmar("Excluir compromisso", <>Excluir <b>{c.titulo}</b>? Isso não pode ser desfeito.</>, "Excluir", "Cancelar")) {
      await excluirCompromisso(c.id!);
      avisar("Compromisso excluído.");
    }
  }

  const novo = (): Compromisso => ({
    titulo: "",
    data: diaSel,
    hora: "",
    clienteId: null,
    local: "",
    observacoes: "",
    status: "Agendado",
    lembreteMin: 15,
  });

  return (
    <Janela
      titulo="Agenda"
      resumo="Compromissos e lembretes. O lembrete aparece com o app aberto."
      acoes={
        <button className="primario" onClick={() => setEditando(novo())}>
          <CalendarPlus size={16} aria-hidden /> Novo Compromisso
        </button>
      }
    >
      <div className="agenda">
        <section className="calendario">
          <div className="calendario-topo">
            <button onClick={() => mudarMes(-1)} aria-label="Mês anterior">
              <ChevronLeft size={18} />
            </button>
            <h2>
              {nomeMes(mes + 1)} de {ano}
            </h2>
            <button onClick={() => mudarMes(1)} aria-label="Próximo mês">
              <ChevronRight size={18} />
            </button>
            <button
              onClick={() => {
                setAno(agora.getFullYear());
                setMes(agora.getMonth());
                setDiaSel(hoje());
              }}
            >
              Hoje
            </button>
          </div>
          <div className="grade-calendario">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
              <div key={d} className="cabecalho-dia">
                {d}
              </div>
            ))}
            {dias.map((d) => {
              const itens = (porDia.get(d) ?? []).filter((c) => c.status !== "Cancelado");
              const foraDoMes = deISO(d).getMonth() !== mes;
              return (
                <button
                  key={d}
                  className={`dia ${foraDoMes ? "fora" : ""} ${d === hoje() ? "hoje" : ""} ${d === diaSel ? "selecionado" : ""}`}
                  onClick={() => setDiaSel(d)}
                  onDoubleClick={() => setEditando({ ...novo(), data: d })}
                >
                  <span className="numero-dia">{Number(d.slice(8))}</span>
                  {itens.slice(0, 2).map((c) => (
                    <span key={c.id} className={`mini-compromisso ${c.status === "Concluído" ? "feito" : ""}`}>
                      {c.hora && `${c.hora} `}
                      {c.titulo}
                    </span>
                  ))}
                  {itens.length > 2 && <span className="mais">+{itens.length - 2}</span>}
                </button>
              );
            })}
          </div>
        </section>

        <section className="dia-detalhe">
          <h2>
            {nomeDiaSemana(diaSel)}, {formatarData(diaSel)}
          </h2>
          {doDia.length === 0 && (
            <p className="vazio">
              Nenhum compromisso.
              <br />
              <button className="link" onClick={() => setEditando(novo())}>
                Marcar um compromisso neste dia
              </button>
            </p>
          )}
          {doDia.map((c) => (
            <div key={c.id} className={`cartao-compromisso ${c.status !== "Agendado" ? "encerrado" : ""}`}>
              <div className="cartao-titulo">
                <b>{c.hora || "Dia inteiro"}</b>
                <span className={`pilula ${COR[c.status]}`}>{c.status}</span>
                {c.lembreteMin !== null && c.status === "Agendado" && (
                  <span className="dica" title="Lembrete">
                    <Bell size={13} aria-hidden /> {LEMBRETES.find((l) => l.valor === c.lembreteMin)?.nome}
                  </span>
                )}
              </div>
              <div className="titulo-compromisso">{c.titulo}</div>
              {c.clienteId && <div className="dica">Cliente: {dados?.nomes.get(c.clienteId) ?? "—"}</div>}
              {c.local && <div className="dica">Local: {c.local}</div>}
              {c.observacoes && <div>{c.observacoes}</div>}
              <div className="acoes">
                {c.status === "Agendado" ? (
                  <>
                    <button onClick={() => mudarStatus(c, "Concluído")}>
                      <Check size={15} aria-hidden /> Concluir
                    </button>
                    <button onClick={() => mudarStatus(c, "Cancelado")}>
                      <X size={15} aria-hidden /> Cancelar
                    </button>
                  </>
                ) : (
                  <button onClick={() => mudarStatus(c, "Agendado")}>Reabrir</button>
                )}
                <button onClick={() => setEditando(c)}>
                  <Pencil size={15} aria-hidden /> Editar
                </button>
                <button onClick={() => excluir(c)} aria-label="Excluir">
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </section>
      </div>

      {editando && <ModalCompromisso inicial={editando} aoFechar={() => setEditando(null)} />}
    </Janela>
  );
}

export function ModalCompromisso({ inicial, aoFechar }: { inicial: Compromisso; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const clientes = useLiveQuery(listarClientes);
  const [c, setC] = useState(inicial);
  const [cliente, setCliente] = useState<string | null>(null);
  const nomeInicial = clientes?.find((x) => x.id === inicial.clienteId)?.empresa ?? "";
  const textoCliente = cliente ?? nomeInicial;

  async function salvar() {
    if (!c.titulo.trim()) return avisar("Dê um título ao compromisso.", "erro");
    if (!c.data) return avisar("Escolha a data.", "erro");
    let clienteId: number | null = null;
    if (textoCliente.trim()) {
      const achado = clientes?.find((x) => normalizar(x.empresa) === normalizar(textoCliente));
      if (!achado) return avisar("Cliente não encontrado. Escolha da lista ou deixe em branco.", "erro");
      clienteId = achado.id!;
    }
    const lembreteMin = c.lembreteMin !== null && !c.hora && c.lembreteMin < 1440 ? 1440 : c.lembreteMin;
    await salvarCompromisso({ ...c, titulo: c.titulo.trim(), clienteId, lembreteMin, avisado: false });
    avisar(inicial.id ? "Compromisso atualizado." : "Compromisso marcado.");
    aoFechar();
  }

  return (
    <Modal
      titulo={inicial.id ? "Editar compromisso" : "Novo compromisso"}
      aoFechar={aoFechar}
      largura={560}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Título *" largo>
          <input value={c.titulo} onChange={(e) => setC({ ...c, titulo: e.target.value })} autoFocus placeholder="ex.: Visita técnica" />
        </Campo>
        <Campo rotulo="Data">
          <input type="date" value={c.data} onChange={(e) => setC({ ...c, data: e.target.value })} />
        </Campo>
        <Campo rotulo="Hora (vazio = dia inteiro)">
          <input type="time" value={c.hora} onChange={(e) => setC({ ...c, hora: e.target.value })} />
        </Campo>
        <Campo rotulo="Cliente (opcional)">
          <input list="clientes-agenda" value={textoCliente} onChange={(e) => setCliente(e.target.value)} />
          <datalist id="clientes-agenda">
            {(clientes ?? []).map((x) => (
              <option key={x.id} value={x.empresa} />
            ))}
          </datalist>
        </Campo>
        <Campo rotulo="Local">
          <input value={c.local} onChange={(e) => setC({ ...c, local: e.target.value })} />
        </Campo>
        <Campo rotulo="Lembrete">
          <select
            value={String(c.lembreteMin)}
            onChange={(e) => setC({ ...c, lembreteMin: e.target.value === "null" ? null : Number(e.target.value) })}
          >
            {LEMBRETES.map((l) => (
              <option key={String(l.valor)} value={String(l.valor)}>
                {l.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Observações" largo>
          <textarea rows={3} value={c.observacoes} onChange={(e) => setC({ ...c, observacoes: e.target.value })} />
        </Campo>
      </div>
      {!c.hora && c.lembreteMin !== null && c.lembreteMin < 1440 && (
        <p className="dica">Sem hora marcada, o lembrete vem no dia anterior.</p>
      )}
    </Modal>
  );
}
