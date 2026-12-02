import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarClock, Eye, MessageCircle, PhoneCall, MessageSquareText } from "lucide-react";
import { atualizarCliente, listarClientes, ultimosContatos } from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useAvisos } from "../componentes/Avisos";
import { EtiquetaSituacao, EtiquetaVip } from "../componentes/Etiquetas";
import { montarInfo, type ClienteInfo } from "../lib/carteira";
import { diasEntre, formatarData, hoje, somarDias } from "../lib/datas";
import { formatarTelefone } from "../lib/texto";

type Aba = "atrasados" | "hoje" | "proximos" | "semData";

const ABAS: { id: Aba; nome: string }[] = [
  { id: "atrasados", nome: "Atrasados" },
  { id: "hoje", nome: "Hoje" },
  { id: "proximos", nome: "Próximos" },
  { id: "semData", nome: "Sem data marcada" },
];

/** Follow-ups: todos os clientes organizados pela data do próximo contato. */
export function FollowUps() {
  const dados = useLiveQuery(async () => {
    const [clientes, ultimos] = await Promise.all([listarClientes(), ultimosContatos()]);
    return { infos: montarInfo(clientes).filter((i) => !i.c.arquivado), ultimos };
  });
  const [aba, setAba] = useState<Aba>("atrasados");
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const [reagendando, setReagendando] = useState(false);
  const dia = hoje();

  const grupos = useMemo(() => {
    const g: Record<Aba, ClienteInfo[]> = { atrasados: [], hoje: [], proximos: [], semData: [] };
    for (const i of dados?.infos ?? []) {
      const p = i.c.proximoContato;
      if (!p) g.semData.push(i);
      else if (p < dia) g.atrasados.push(i);
      else if (p === dia) g.hoje.push(i);
      else g.proximos.push(i);
    }
    const porData = (a: ClienteInfo, b: ClienteInfo) =>
      (a.c.proximoContato ?? "").localeCompare(b.c.proximoContato ?? "") || Number(b.c.vip) - Number(a.c.vip);
    g.atrasados.sort(porData);
    g.hoje.sort((a, b) => Number(b.c.vip) - Number(a.c.vip));
    g.proximos.sort(porData);
    g.semData.sort((a, b) => b.diasSemContato - a.diasSemContato);
    return g;
  }, [dados, dia]);

  const lista = grupos[aba];
  const selecionado = lista.find((i) => i.id === selecionadoId);
  const { acoes, modais } = useAcoesCliente(selecionado);

  return (
    <Janela
      titulo="Follow-ups"
      resumo={`${grupos.atrasados.length} atrasados · ${grupos.hoje.length} para hoje · ${grupos.proximos.length} agendados`}
      acoes={
        <>
          <button className="primario" onClick={acoes.contato} disabled={!selecionado}>
            <PhoneCall size={16} aria-hidden /> Registrar Contato
          </button>
          <button onClick={acoes.whatsapp} disabled={!selecionado}>
            <MessageCircle size={16} aria-hidden /> Abrir WhatsApp
          </button>
          <button onClick={acoes.mensagem} disabled={!selecionado}>
            <MessageSquareText size={16} aria-hidden /> Copiar Mensagem
          </button>
          <button onClick={() => setReagendando(true)} disabled={!selecionado}>
            <CalendarClock size={16} aria-hidden /> Reagendar
          </button>
          <button onClick={acoes.detalhes} disabled={!selecionado}>
            <Eye size={16} aria-hidden /> Ver Detalhes
          </button>
        </>
      }
    >
      <div className="abas abas-pagina">
        {ABAS.map((a) => (
          <button key={a.id} className={aba === a.id ? "ativa" : ""} onClick={() => setAba(a.id)}>
            {a.nome}{" "}
            <span className={`contador ${a.id === "atrasados" && grupos.atrasados.length ? "contador-alerta" : ""}`}>
              {grupos[a.id].length}
            </span>
          </button>
        ))}
      </div>

      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Próximo Contato</th>
              <th>Empresa</th>
              <th>Contato</th>
              <th>Telefone</th>
              <th>Situação</th>
              <th>VIP</th>
              <th>Último contato</th>
              <th>O que ficou combinado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((i) => {
              const u = dados?.ultimos.get(i.id);
              const p = i.c.proximoContato;
              return (
                <tr
                  key={i.id}
                  className={i.id === selecionadoId ? "selecionada" : ""}
                  onClick={() => setSelecionadoId(i.id)}
                  onDoubleClick={() => acoes.contato()}
                >
                  <td>
                    {!p ? (
                      <span className="txt-apagado">—</span>
                    ) : p < dia ? (
                      <span className="pilula pilula-vermelha">
                        {formatarData(p)} · {diasEntre(p, dia)} {diasEntre(p, dia) === 1 ? "dia" : "dias"}
                      </span>
                    ) : p === dia ? (
                      <span className="pilula pilula-azul">Hoje</span>
                    ) : p === somarDias(dia, 1) ? (
                      <span className="pilula pilula-laranja">Amanhã</span>
                    ) : (
                      formatarData(p)
                    )}
                  </td>
                  <td>
                    <b>{i.c.empresa}</b>
                  </td>
                  <td className={i.c.contatoNome ? "" : "txt-apagado"}>{i.c.contatoNome || "—"}</td>
                  <td>{formatarTelefone(i.c.telefone)}</td>
                  <td>
                    <EtiquetaSituacao situacao={i.situacao} />
                  </td>
                  <td>
                    <EtiquetaVip vip={i.c.vip} />
                  </td>
                  <td>{u ? `${formatarData(u.data)} · ${u.tipo} · ${u.resultado}` : <span className="txt-apagado">Nunca</span>}</td>
                  <td className="celula-longa" title={u?.observacao}>
                    {u?.observacao || "—"}
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr>
                <td colSpan={8} className="vazio">
                  {aba === "atrasados" ? "Nenhum follow-up atrasado. 🎉" : "Nenhum cliente aqui."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {aba === "semData" && (
        <p className="dica">Clientes sem próximo contato marcado, do que está há mais tempo sem conversa para o mais recente.</p>
      )}

      {modais}
      {reagendando && selecionado && <ModalReagendar i={selecionado} aoFechar={() => setReagendando(false)} />}
    </Janela>
  );
}

function ModalReagendar({ i, aoFechar }: { i: ClienteInfo; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const [data, setData] = useState(i.c.proximoContato && i.c.proximoContato >= hoje() ? i.c.proximoContato : somarDias(hoje(), 1));
  return (
    <Modal
      titulo={`Reagendar · ${i.c.empresa}`}
      subtitulo="Só muda a data do próximo contato (não registra conversa)."
      aoFechar={aoFechar}
      largura={440}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button
              className="primario"
              onClick={async () => {
                if (!data || data < hoje()) return avisar("Escolha uma data de hoje em diante.", "erro");
                await atualizarCliente(i.id, { proximoContato: data });
                avisar(`Próximo contato com ${i.c.empresa}: ${formatarData(data)}.`);
                aoFechar();
              }}
            >
              Salvar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="acoes" style={{ marginBottom: 12 }}>
        {[1, 3, 7, 15].map((d) => (
          <button key={d} onClick={() => setData(somarDias(hoje(), d))}>
            +{d} {d === 1 ? "dia" : "dias"}
          </button>
        ))}
      </div>
      <Campo rotulo="Próximo contato">
        <input type="date" value={data} min={hoje()} onChange={(e) => setData(e.target.value)} />
      </Campo>
    </Modal>
  );
}
