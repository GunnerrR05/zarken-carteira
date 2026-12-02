import { useMemo, useState } from "react";
import { db } from "../db/db";
import { Janela, Modal } from "../componentes/Janela";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useAvisos } from "../componentes/Avisos";
import { cidadeUf, useCarteira, type ClienteInfo } from "../lib/carteira";
import { diasEntre, formatarData, hoje, nomeDiaSemana, somarDias } from "../lib/datas";
import { DIAS_SEM_CONTATO } from "../lib/regras";
import { arquivarCliente } from "../lib/acoes";

interface ItemDoDia {
  i: ClienteInfo;
  motivo: string;
  prioridade: number;
}

function motivoDoDia(i: ClienteInfo, dia: string): ItemDoDia | null {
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
  if (c.vip && i.situacao === "INATIVO") return { i, motivo: "VIP inativo", prioridade: 4 };
  if (viraSemana) return { i, motivo: "Virou inativo esta semana", prioridade: 5 };
  if (i.semContato30) return { i, motivo: `Sem contato há ${DIAS_SEM_CONTATO}+ dias`, prioridade: 6 };
  return null;
}

export function PainelDoDia() {
  const carteira = useCarteira();
  const dia = hoje();
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const [alertaFechado, setAlertaFechado] = useState(false);

  const itens = useMemo(
    () =>
      (carteira ?? [])
        .map((i) => motivoDoDia(i, dia))
        .filter((x): x is ItemDoDia => x !== null)
        .sort((a, b) => a.prioridade - b.prioridade || Number(b.i.c.vip) - Number(a.i.c.vip)),
    [carteira, dia],
  );

  const selecionado = itens.find((x) => x.i.id === selecionadoId)?.i;
  const { acoes, modais } = useAcoesCliente(selecionado);

  if (!carteira) return null;

  const ativos = carteira.filter((i) => i.situacao === "ATIVO").length;
  const vip = carteira.filter((i) => i.c.vip);
  const atrasados = carteira.filter((i) => i.atrasado).length;
  const sem30 = carteira.filter((i) => i.semContato30);
  const viraram = carteira.filter(
    (i) => i.viraInativoEm && i.viraInativoEm <= dia && i.viraInativoEm >= somarDias(dia, -6),
  ).length;
  const registros = carteira.filter((i) => i.registro === "vencendo" || i.registro === "vencido").length;

  const vencidosSemResposta = carteira.filter(
    (i) => i.registro === "vencido" && i.c.registroDecidido !== i.venceRegistro,
  );

  return (
    <Janela
      titulo="Painel do Dia"
      resumo={`${nomeDiaSemana(dia)}, ${formatarData(dia)}`}
      acoes={
        <>
          <button onClick={acoes.contato}>Registrar Contato</button>
          <button onClick={acoes.whatsapp}>Abrir WhatsApp</button>
          <button onClick={acoes.detalhes}>Ver Detalhes</button>
        </>
      }
    >
      <div className="cartoes-linha">
        <section className="bloco">
          <h3>Resumo da carteira</h3>
          <div className="cartoes">
            <Numero rotulo="Clientes" valor={carteira.length} />
            <Numero rotulo="Ativos" valor={ativos} cor="ativo" />
            <Numero rotulo="Inativos" valor={carteira.length - ativos} cor="inativo" />
            <Numero rotulo="VIP" valor={vip.length} />
          </div>
        </section>
        <section className="bloco">
          <h3>Não deixe esfriar</h3>
          <div className="cartoes">
            <Numero rotulo="Contatos atrasados" valor={atrasados} cor="inativo" />
            <Numero
              rotulo={`Sem contato há ${DIAS_SEM_CONTATO}+ dias (VIP: ${sem30.filter((i) => i.c.vip).length})`}
              valor={sem30.length}
            />
            <Numero rotulo="Viraram inativos esta semana" valor={viraram} />
            <Numero rotulo="Registros vencendo ou vencidos" valor={registros} />
          </div>
        </section>
      </div>

      <h3>Contatar hoje ({itens.length})</h3>
      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Empresa</th>
              <th>Nome</th>
              <th>Cidade/UF</th>
              <th>Situação</th>
              <th>VIP</th>
              <th>Equipamento</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            {itens.map(({ i, motivo, prioridade }) => (
              <tr
                key={i.id}
                className={`${prioridade <= 2 ? "linha-alerta" : ""} ${i.id === selecionadoId ? "selecionada" : ""}`}
                onClick={() => setSelecionadoId(i.id)}
                onDoubleClick={() => acoes.contato()}
              >
                <td>{i.c.empresa}</td>
                <td className="txt-apagado">{i.c.contatoNome || "—"}</td>
                <td>{cidadeUf(i.c)}</td>
                <td className={i.situacao === "ATIVO" ? "txt-ativo" : "txt-inativo"}>
                  <b>{i.situacao}</b>
                </td>
                <td>{i.c.vip ? "SIM" : "NÃO"}</td>
                <td>{i.c.equipamento || "—"}</td>
                <td className={prioridade <= 2 ? "txt-inativo" : ""}>{motivo}</td>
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

function Numero({ rotulo, valor, cor }: { rotulo: string; valor: number; cor?: "ativo" | "inativo" }) {
  return (
    <div className="cartao">
      <div className="cartao-rotulo">{rotulo}</div>
      <div className={`cartao-valor ${cor ? `txt-${cor}` : ""}`}>{valor}</div>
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
    await db.clientes.update(i.id, { registroDecidido: i.venceRegistro });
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
