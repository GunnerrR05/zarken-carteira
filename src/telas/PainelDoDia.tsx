import { useMemo, useState } from "react";
import { atualizarCliente, listarCompromissos } from "../db/db";
import { useLiveQuery } from "dexie-react-hooks";
import { useNavigate } from "react-router-dom";
import {
  AlarmClock,
  CalendarClock,
  ClipboardCheck,
  Eye,
  MessageCircle,
  MessageSquareText,
  PhoneCall,
  Snowflake,
  Star,
  TrendingDown,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Janela, Modal } from "../componentes/Janela";
import { EtiquetaSituacao, EtiquetaVip } from "../componentes/Etiquetas";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useAvisos } from "../componentes/Avisos";
import { cidadeUf, useCarteira, type ClienteInfo } from "../lib/carteira";
import { diasEntre, formatarData, hoje, nomeDiaSemana, somarDias } from "../lib/datas";
import { DIAS_SEM_CONTATO } from "../lib/regras";
import { arquivarCliente } from "../lib/acoes";
import { useSuprimentos, type InfoSuprimento } from "../lib/suprimentos";
import { textoFaltam, useCrms } from "../lib/crm";

interface ItemDoDia {
  i: ClienteInfo;
  motivo: string;
  prioridade: number;
}

function motivoDoDia(i: ClienteInfo, dia: string, oferta?: InfoSuprimento): ItemDoDia | null {
  const c = i.c;
  const viraSemana = i.viraInativoEm && i.viraInativoEm <= dia && i.viraInativoEm >= somarDias(dia, -6);
  if (i.atrasado) return { i, motivo: "Contato atrasado", prioridade: 0 };
  if (i.contatoHoje) return { i, motivo: "Próximo contato hoje", prioridade: 1 };
  // Já tem contato marcado para frente: não precisa aparecer hoje.
  if (c.proximoContato && c.proximoContato > dia) return null;
  if (i.registro === "vencido") return { i, motivo: "Registro vencido", prioridade: 2 };
  if (i.registro === "vencendo" && i.venceRegistro) {
    return { i, motivo: `Registro vence em ${diasEntre(dia, i.venceRegistro)} dias`, prioridade: 3 };
  }
  if (oferta?.estado === "atrasada") return { i, motivo: "Oferta de suprimentos atrasada", prioridade: 3 };
  if (c.vip && i.situacao === "INATIVO") return { i, motivo: "VIP inativo", prioridade: 4 };
  if (oferta?.estado === "hoje") return { i, motivo: "Oferecer suprimentos hoje", prioridade: 4 };
  if (viraSemana) return { i, motivo: "Virou inativo esta semana", prioridade: 5 };
  if (i.semContato30) return { i, motivo: `Sem contato há ${DIAS_SEM_CONTATO}+ dias`, prioridade: 6 };
  return null;
}

export function PainelDoDia() {
  const carteira = useCarteira();
  const suprimentos = useSuprimentos();
  const crms = useCrms();
  const agendaHoje = useLiveQuery(() => listarCompromissos(hoje(), hoje()));
  const navegar = useNavigate();
  const dia = hoje();
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const [alertaFechado, setAlertaFechado] = useState(false);

  const ofertas = useMemo(() => new Map((suprimentos ?? []).map((s) => [s.i.id, s])), [suprimentos]);
  const itens = useMemo(
    () =>
      (carteira ?? [])
        .map((i) => motivoDoDia(i, dia, ofertas.get(i.id)))
        .filter((x): x is ItemDoDia => x !== null)
        .sort((a, b) => a.prioridade - b.prioridade || Number(b.i.c.vip) - Number(a.i.c.vip)),
    [carteira, dia, ofertas],
  );

  const selecionado = itens.find((x) => x.i.id === selecionadoId)?.i;
  const { acoes, modais } = useAcoesCliente(selecionado);

  if (!carteira) return null;

  const ativos = carteira.filter((i) => i.situacao === "ATIVO").length;
  const inativos = carteira.filter((i) => i.situacao === "INATIVO").length;
  const prospects = carteira.filter((i) => i.situacao === "PROSPECT").length;
  const vip = carteira.filter((i) => i.c.vip);
  const atrasados = carteira.filter((i) => i.atrasado).length;
  const sem30 = carteira.filter((i) => i.semContato30);
  const viraram = carteira.filter(
    (i) => i.viraInativoEm && i.viraInativoEm <= dia && i.viraInativoEm >= somarDias(dia, -6),
  ).length;
  const registros = carteira.filter((i) => i.registro === "vencendo" || i.registro === "vencido").length;

  const crmVencendo = (crms ?? []).filter((x) => x.estado === "vencendo");
  const crmVencidos = (crms ?? []).filter((x) => x.estado === "vencido").length;

  const vencidosSemResposta = carteira.filter(
    (i) => i.registro === "vencido" && i.c.registroDecidido !== i.venceRegistro,
  );

  return (
    <Janela
      titulo="Painel do Dia"
      resumo={`${nomeDiaSemana(dia)}, ${formatarData(dia)}`}
    >
      <section>
        <h2 className="titulo-secao">Resumo da carteira</h2>
        <div className="indicadores">
          <Numero rotulo="Clientes na carteira" valor={carteira.length} icone={Users} />
          <Numero rotulo="Ativos" valor={ativos} icone={UserCheck} cor="verde" />
          <Numero rotulo="Inativos" valor={inativos} icone={UserX} cor="vermelho" />
          <Numero rotulo="Prospects (ainda não compraram)" valor={prospects} icone={UserPlus} />
          <Numero rotulo="Clientes VIP" valor={vip.length} icone={Star} cor="ouro" />
        </div>
      </section>

      <section>
        <h2 className="titulo-secao">Não deixe esfriar</h2>
        <div className="indicadores">
          <Numero
            rotulo="Contatos atrasados"
            valor={atrasados}
            icone={AlarmClock}
            cor={atrasados ? "vermelho" : undefined}
          />
          <Numero
            rotulo={`Sem contato há ${DIAS_SEM_CONTATO}+ dias`}
            detalhe={`${sem30.filter((i) => i.c.vip).length} são VIP`}
            valor={sem30.length}
            icone={Snowflake}
          />
          <Numero rotulo="Viraram inativos esta semana" valor={viraram} icone={TrendingDown} />
          <Numero
            rotulo="Registros vencendo ou vencidos"
            valor={registros}
            icone={CalendarClock}
            cor={registros ? "vermelho" : undefined}
          />
          <Numero
            rotulo="CRMs para registrar de novo"
            valor={crmVencendo.length}
            detalhe={crmVencidos ? `${crmVencidos} já ${crmVencidos === 1 ? "venceu" : "venceram"}` : undefined}
            icone={ClipboardCheck}
            cor={crmVencendo.length ? "vermelho" : undefined}
          />
        </div>
      </section>

      {crmVencendo.length > 0 && (
        <section className="agenda-hoje">
          <h2 className="titulo-secao">Registrar CRM de novo</h2>
          <div className="itens-agenda-hoje">
            {crmVencendo.map((x) => (
              <button key={x.id} className="item-agenda-hoje item-crm" onClick={() => navegar("/crm")}>
                <b>{x.nome}</b> {textoFaltam(x)} ({formatarData(x.vence)})
              </button>
            ))}
          </div>
        </section>
      )}

      {agendaHoje && agendaHoje.filter((c) => c.status === "Agendado").length > 0 && (
        <section className="agenda-hoje">
          <h2 className="titulo-secao">Agenda de hoje</h2>
          <div className="itens-agenda-hoje">
            {agendaHoje
              .filter((c) => c.status === "Agendado")
              .map((c) => (
                <button key={c.id} className="item-agenda-hoje" onClick={() => navegar("/agenda")}>
                  <b>{c.hora || "Dia inteiro"}</b> {c.titulo}
                </button>
              ))}
          </div>
        </section>
      )}

      <div className="titulo-com-acoes">
        <h2 className="titulo-secao">Contatar hoje · {itens.length}</h2>
        <div className="acoes">
          <button className="primario" onClick={acoes.contato} disabled={!selecionado}>
            <PhoneCall size={16} aria-hidden /> Registrar Contato
          </button>
          <button onClick={acoes.whatsapp} disabled={!selecionado}>
            <MessageCircle size={16} aria-hidden /> Abrir WhatsApp
          </button>
          <button onClick={acoes.mensagem} disabled={!selecionado}>
            <MessageSquareText size={16} aria-hidden /> Copiar Mensagem
          </button>
          <button onClick={acoes.detalhes} disabled={!selecionado}>
            <Eye size={16} aria-hidden /> Ver Detalhes
          </button>
        </div>
      </div>
      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Motivo</th>
              <th>Empresa</th>
              <th>Contato</th>
              <th>Cidade/UF</th>
              <th>Situação</th>
              <th>VIP</th>
              <th>Equipamento</th>
            </tr>
          </thead>
          <tbody>
            {itens.map(({ i, motivo, prioridade }) => (
              <tr
                key={i.id}
                className={i.id === selecionadoId ? "selecionada" : ""}
                onClick={() => setSelecionadoId(i.id)}
                onDoubleClick={() => acoes.contato()}
              >
                <td>
                  <span
                    className={`pilula ${
                      prioridade <= 2 ? "pilula-vermelha" : prioridade === 3 ? "pilula-laranja" : "pilula-azul"
                    }`}
                  >
                    {motivo}
                  </span>
                </td>
                <td>
                  <b>{i.c.empresa}</b>
                </td>
                <td className={i.c.contatoNome ? "" : "txt-apagado"}>{i.c.contatoNome || "—"}</td>
                <td>{cidadeUf(i.c)}</td>
                <td>
                  <EtiquetaSituacao situacao={i.situacao} />
                </td>
                <td>
                  <EtiquetaVip vip={i.c.vip} />
                </td>
                <td className={i.c.equipamento ? "" : "txt-apagado"}>{i.c.equipamento || "—"}</td>
              </tr>
            ))}
            {itens.length === 0 && (
              <tr>
                <td colSpan={7} className="vazio">
                  Nenhum cliente para contatar hoje. 🎉
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modais}
      {!alertaFechado && vencidosSemResposta.length > 0 && (
        <AlertaRegistroVencido lista={vencidosSemResposta} aoFechar={() => setAlertaFechado(true)} />
      )}
    </Janela>
  );
}

export function Numero({
  rotulo,
  valor,
  icone: Icone,
  cor,
  detalhe,
}: {
  rotulo: string;
  valor: number;
  icone: LucideIcon;
  cor?: "verde" | "vermelho" | "ouro";
  detalhe?: string;
}) {
  return (
    <div className={`indicador ${cor ? `indicador-${cor}` : ""}`}>
      <div className="indicador-icone">
        <Icone size={20} aria-hidden />
      </div>
      <div>
        <div className="numero">{valor}</div>
        <div className="rotulo">{rotulo}</div>
        {detalhe && <div className="detalhe">{detalhe}</div>}
      </div>
    </div>
  );
}

/** Registro venceu: pergunta se ela quer arquivar (o cliente nunca sai sozinho). */
function AlertaRegistroVencido({ lista, aoFechar }: { lista: ClienteInfo[]; aoFechar: () => void }) {
  const { avisar } = useAvisos();

  async function arquivar(i: ClienteInfo) {
    await arquivarCliente(i.id, true);
    avisar(`${i.c.empresa} foi arquivado.`);
  }
  async function manter(i: ClienteInfo) {
    await atualizarCliente(i.id, { registroDecidido: i.venceRegistro });
  }

  return (
    <Modal
      titulo="Registro vencido"
      subtitulo="Estes clientes passaram 90 dias sem compra desde o último registro. Quer arquivar?"
      aoFechar={aoFechar}
      largura={620}
      rodape={
        <>
          <span className="dica">Clientes mantidos não são perguntados de novo até o próximo vencimento.</span>
          <button onClick={aoFechar}>Decidir depois</button>
        </>
      }
    >
      <div className="lista-alerta">
        {lista.map((i) => (
          <div key={i.id} className="linha-decisao">
            <div>
              <b>{i.c.empresa}</b> · {cidadeUf(i.c)} · venceu em {formatarData(i.venceRegistro)}
            </div>
            <div className="acoes">
              <button onClick={() => arquivar(i)}>Arquivar</button>
              <button onClick={() => manter(i)}>Manter na carteira</button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
