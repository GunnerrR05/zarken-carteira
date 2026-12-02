import { useEffect, useMemo, useState } from "react";
import { CircleCheck, CircleX, Copy, Eye, FileDown, MessageCircle, PhoneCall, Undo2 } from "lucide-react";
import { lerConfig, salvarConfig } from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useAvisos } from "../componentes/Avisos";
import { EtiquetaVip } from "../componentes/Etiquetas";
import { cidadeUf, useCarteira, type ClienteInfo } from "../lib/carteira";
import { formatarData, hoje } from "../lib/datas";
import { exportarExcel } from "../lib/excel";
import { marcarReativacao, reativacaoDe, registrarTentativa } from "../lib/acoes";
import { copiarTexto } from "../lib/whatsapp";
import { preencherMensagem } from "../lib/mensagens";

const MENSAGEM_PADRAO =
  "{saudacao}, {nome}! Tudo bem? Faz um tempo que a gente não conversa, como estão as coisas por aí na {empresa}? Se precisar de algo, estou à disposição 😊";

const COR_STATUS: Record<string, string> = {
  "Não iniciado": "pilula-cinza",
  "Em contato": "pilula-azul",
  Reativado: "pilula-verde",
  Perdido: "pilula-vermelha",
};

type Aba = "compraram" | "semCompra";

export function Reativacao() {
  const { avisar, confirmar } = useAvisos();
  const carteira = useCarteira();
  const [aba, setAba] = useState<Aba>("compraram");
  const [mostrarPerdidos, setMostrarPerdidos] = useState(false);
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [perdendo, setPerdendo] = useState<ClienteInfo | null>(null);

  useEffect(() => {
    lerConfig("mensagemReativacao", MENSAGEM_PADRAO).then(setMensagem);
  }, []);

  const inativos = useMemo(() => (carteira ?? []).filter((i) => i.situacao === "INATIVO"), [carteira]);
  const mesAtual = hoje().slice(0, 7);
  const reativadosMes = (carteira ?? []).filter((i) => i.c.reativacao?.reativadoEm?.startsWith(mesAtual)).length;
  const perdidos = inativos.filter((i) => i.c.reativacao?.status === "Perdido").length;

  const visiveis = inativos.filter((i) => mostrarPerdidos || i.c.reativacao?.status !== "Perdido");
  const compraram = visiveis.filter((i) => i.ultimaCompra);
  const semCompra = visiveis.filter((i) => !i.ultimaCompra);
  const lista = (aba === "compraram" ? compraram : semCompra).sort(
    (a, b) => Number(b.c.vip) - Number(a.c.vip) || (a.diasSemComprar ?? 99999) - (b.diasSemComprar ?? 99999),
  );

  const selecionado = lista.find((i) => i.id === selecionadoId);
  const { acoes, modais } = useAcoesCliente(selecionado, {
    contato: {
      rotulo: "Tentativa de reativação",
      aoSalvar: async () => {
        if (selecionado) await registrarTentativa(selecionado.c);
      },
    },
  });

  async function copiar() {
    if (!selecionado) return;
    const ok = await copiarTexto(preencherMensagem(mensagem, selecionado.c));
    avisar(ok ? "Mensagem copiada. É só colar no WhatsApp." : "Não foi possível copiar.", ok ? "ok" : "erro");
  }

  async function reativado() {
    if (!selecionado) return;
    const ok = await confirmar(
      "Marcar reativado",
      <>
        Marcar <b>{selecionado.c.empresa}</b> como reativado? Se ele já comprou, prefira <b>Registrar Compra</b> (o
        cliente vira ativo e a venda conta na meta).
      </>,
      "Marcar reativado",
      "Cancelar",
    );
    if (ok) {
      await marcarReativacao(selecionado.c, "Reativado");
      avisar(`${selecionado.c.empresa} marcado como reativado.`);
    }
  }

  function exportar() {
    exportarExcel(
      "reativacao.xlsx",
      "Reativação",
      lista.map((i) => {
        const r = reativacaoDe(i.c);
        return {
          Status: r.status,
          Contato: i.c.contatoNome,
          Empresa: i.c.empresa,
          "CNPJ/CPF": i.c.cnpjCpf,
          "Cidade/UF": cidadeUf(i.c),
          VIP: i.c.vip ? "SIM" : "NÃO",
          Equipamento: i.c.equipamento,
          "Última Compra": formatarData(i.ultimaCompra),
          "Dias sem comprar": i.diasSemComprar ?? "",
          Tentativas: r.tentativas,
          "Última Tentativa": formatarData(r.ultimaTentativa),
          "Motivo da parada": r.motivo,
        };
      }),
    );
  }

  const statusSel = selecionado ? reativacaoDe(selecionado.c).status : null;

  return (
    <Janela
      titulo="Reativação de Inativos"
      resumo={`${inativos.length} inativos · Reativados este mês: ${reativadosMes} · Perdidos: ${perdidos}`}
      acoes={
        <>
          <button className="primario" onClick={acoes.contato} disabled={!selecionado}>
            <PhoneCall size={16} aria-hidden /> Registrar Tentativa
          </button>
          <button onClick={acoes.whatsapp} disabled={!selecionado}>
            <MessageCircle size={16} aria-hidden /> Abrir WhatsApp
          </button>
          <button onClick={acoes.compra} disabled={!selecionado}>
            <CircleCheck size={16} aria-hidden /> Registrar Compra
          </button>
          <button onClick={reativado} disabled={!selecionado || statusSel === "Reativado"}>
            <CircleCheck size={16} aria-hidden /> Marcar Reativado
          </button>
          {statusSel === "Perdido" ? (
            <button onClick={() => selecionado && marcarReativacao(selecionado.c, "Não iniciado")}>
              <Undo2 size={16} aria-hidden /> Desfazer Perdido
            </button>
          ) : (
            <button onClick={() => selecionado && setPerdendo(selecionado)} disabled={!selecionado}>
              <CircleX size={16} aria-hidden /> Marcar Perdido
            </button>
          )}
          <button onClick={acoes.detalhes} disabled={!selecionado}>
            <Eye size={16} aria-hidden /> Ver Detalhes
          </button>
          <span className="espaco" />
          <button onClick={exportar}>
            <FileDown size={16} aria-hidden /> Exportar Excel
          </button>
        </>
      }
    >
      <div className="abas abas-pagina">
        <button className={aba === "compraram" ? "ativa" : ""} onClick={() => setAba("compraram")}>
          Já compraram <span className="contador">{compraram.length}</span>
        </button>
        <button className={aba === "semCompra" ? "ativa" : ""} onClick={() => setAba("semCompra")}>
          Sem compra no relatório <span className="contador">{semCompra.length}</span>
        </button>
        <span className="espaco" />
        <label className="marcar">
          <input type="checkbox" checked={mostrarPerdidos} onChange={(e) => setMostrarPerdidos(e.target.checked)} />
          Mostrar perdidos
        </label>
      </div>
      {aba === "semCompra" && (
        <p className="dica">
          Estes clientes não têm nenhuma compra nos relatórios importados. Vale confirmar o cadastro (telefone, contato,
          equipamento) antes de oferecer.
        </p>
      )}

      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Status</th>
              <th>Empresa</th>
              <th>Contato</th>
              <th>Cidade/UF</th>
              <th>VIP</th>
              <th>Equipamento</th>
              <th>Última Compra</th>
              <th>Dias sem comprar</th>
              <th>Tentativas</th>
              <th>Última Tentativa</th>
              <th>Motivo da parada</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((i) => {
              const r = reativacaoDe(i.c);
              return (
                <tr
                  key={i.id}
                  className={i.id === selecionadoId ? "selecionada" : ""}
                  onClick={() => setSelecionadoId(i.id)}
                  onDoubleClick={() => acoes.contato()}
                >
                  <td>
                    <span className={`pilula ${COR_STATUS[r.status]}`}>{r.status}</span>
                  </td>
                  <td>
                    <b>{i.c.empresa}</b>
                  </td>
                  <td className={i.c.contatoNome ? "" : "txt-apagado"}>{i.c.contatoNome || "—"}</td>
                  <td>{cidadeUf(i.c)}</td>
                  <td>
                    <EtiquetaVip vip={i.c.vip} />
                  </td>
                  <td className={i.c.equipamento ? "" : "txt-apagado"}>{i.c.equipamento || "—"}</td>
                  <td>{formatarData(i.ultimaCompra)}</td>
                  <td>{i.diasSemComprar ?? "—"}</td>
                  <td>{r.tentativas}</td>
                  <td>{formatarData(r.ultimaTentativa)}</td>
                  <td className="celula-longa">{r.motivo || "—"}</td>
                </tr>
              );
            })}
            {lista.length === 0 && (
              <tr>
                <td colSpan={11} className="vazio">
                  Nenhum cliente aqui.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="caixa-mensagem">
        <div className="titulo-com-acoes">
          <h2 className="titulo-secao">Mensagem da campanha (o nome entra sozinho)</h2>
          <div className="acoes">
            <button onClick={() => salvarConfig("mensagemReativacao", mensagem).then(() => avisar("Mensagem salva."))}>
              Salvar texto
            </button>
            <button className="primario" onClick={copiar} disabled={!selecionado}>
              <Copy size={16} aria-hidden /> Copiar mensagem
            </button>
          </div>
        </div>
        <textarea rows={3} value={mensagem} onChange={(e) => setMensagem(e.target.value)} />
        <div className="dica">
          {selecionado ? (
            <>
              Prévia: <i>{preencherMensagem(mensagem, selecionado.c)}</i>
            </>
          ) : (
            <>Campos: {"{nome}"}, {"{empresa}"}, {"{equipamento}"}, {"{saudacao}"}. Escolha um cliente para ver a prévia.</>
          )}
        </div>
      </section>

      {modais}
      {perdendo && <ModalPerdido i={perdendo} aoFechar={() => setPerdendo(null)} />}
    </Janela>
  );
}

function ModalPerdido({ i, aoFechar }: { i: ClienteInfo; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const [motivo, setMotivo] = useState(i.c.reativacao?.motivo ?? "");
  return (
    <Modal
      titulo={`Marcar perdido · ${i.c.empresa}`}
      subtitulo="O cliente continua na carteira; só sai da lista de reativação."
      aoFechar={aoFechar}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button
              className="primario"
              onClick={async () => {
                await marcarReativacao(i.c, "Perdido", motivo.trim());
                avisar(`${i.c.empresa} marcado como perdido.`);
                aoFechar();
              }}
            >
              Marcar Perdido
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <Campo rotulo="Motivo da parada (opcional)" largo>
        <textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
      </Campo>
    </Modal>
  );
}
