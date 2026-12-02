import { useMemo, useState } from "react";
import { AlarmClock, CalendarClock, CalendarDays, Clock, Eye, FileDown, MessageCircle, PackageCheck, Repeat, Send, ShoppingCart, MessageSquareText } from "lucide-react";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useAvisos } from "../componentes/Avisos";
import { EtiquetaVip } from "../componentes/Etiquetas";
import { cidadeUf } from "../lib/carteira";
import { formatarData, formatarDiaMes, hoje, somarDias } from "../lib/datas";
import { exportarExcel } from "../lib/excel";
import { adiarOferta, alterarCiclo, marcarComprouOferta, ofertaDe, registrarOferta } from "../lib/acoes";
import { ANTECEDENCIA, CICLOS, useSuprimentos, type InfoSuprimento } from "../lib/suprimentos";

function textoProxima(s: InfoSuprimento): { texto: string; cor: string } {
  const d = s.proximaOferta;
  if (s.estado === "atrasada") return { texto: `Atrasada (${formatarDiaMes(d)})`, cor: "pilula-vermelha" };
  if (s.estado === "hoje") return { texto: "Hoje", cor: "pilula-azul" };
  if (d === somarDias(hoje(), 1)) return { texto: `Amanhã (${formatarDiaMes(d)})`, cor: "pilula-laranja" };
  if (s.estado === "semana") return { texto: formatarData(d), cor: "pilula-laranja" };
  return { texto: formatarData(d), cor: "" };
}

export function Suprimentos() {
  const { avisar } = useAvisos();
  const lista = useSuprimentos();
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const [modal, setModal] = useState<"adiar" | "ciclo" | null>(null);

  const selecionado = lista?.find((s) => s.i.id === selecionadoId);
  const { acoes, modais } = useAcoesCliente(selecionado?.i, {
    contato: {
      rotulo: "Oferta de suprimentos",
      aoSalvar: async () => {
        if (selecionado) await registrarOferta(selecionado.i.c);
      },
    },
    compra: {
      rotulo: "Comprou",
      aoSalvar: async (dados) => {
        if (selecionado) await marcarComprouOferta(selecionado.i.id, dados?.data ?? hoje());
      },
    },
  });

  const mes = hoje().slice(0, 7);
  const contagem = useMemo(() => {
    const l = lista ?? [];
    return {
      atrasadas: l.filter((s) => s.estado === "atrasada").length,
      hoje: l.filter((s) => s.estado === "hoje").length,
      semana: l.filter((s) => s.estado === "semana").length,
      compraram: l.filter((s) => {
        const o = ofertaDe(s.i.c);
        // Conta pela data da compra (ofertas antigas, sem essa data, pela data da oferta).
        return o.resultado === "Comprou" && (o.compradoEm ?? o.ultimaOferta ?? "").startsWith(mes);
      }).length,
    };
  }, [lista, mes]);

  function exportar() {
    exportarExcel(
      "suprimentos.xlsx",
      "Suprimentos",
      (lista ?? []).map((s) => {
        const o = ofertaDe(s.i.c);
        return {
          "Próxima Oferta": formatarData(s.proximaOferta),
          Empresa: s.i.c.empresa,
          "CNPJ/CPF": s.i.c.cnpjCpf,
          "Cidade/UF": cidadeUf(s.i.c),
          VIP: s.i.c.vip ? "SIM" : "NÃO",
          Equipamento: s.i.c.equipamento,
          "Ciclo (dias)": s.ciclo,
          "Origem do ciclo": s.origemCiclo,
          "Última Compra": formatarData(s.i.c.ultimaCompra ?? s.i.ultimaCompra),
          "O que costuma comprar": s.costuma,
          "Última Oferta": formatarData(o.ultimaOferta),
          Resultado: o.resultado,
        };
      }),
    );
  }

  return (
    <Janela
      titulo="Oferta de Suprimentos"
      resumo={`Clientes ativos · Próxima oferta = última compra + ciclo − ${ANTECEDENCIA} dias`}
      acoes={
        <>
          <button className="primario" onClick={acoes.contato} disabled={!selecionado}>
            <Send size={16} aria-hidden /> Registrar Oferta
          </button>
          <button onClick={acoes.whatsapp} disabled={!selecionado}>
            <MessageCircle size={16} aria-hidden /> Abrir WhatsApp
          </button>
          <button onClick={acoes.mensagem} disabled={!selecionado}>
            <MessageSquareText size={16} aria-hidden /> Copiar Mensagem
          </button>
          <button onClick={acoes.compra} disabled={!selecionado}>
            <ShoppingCart size={16} aria-hidden /> Comprou
          </button>
          <button onClick={() => setModal("adiar")} disabled={!selecionado}>
            <Clock size={16} aria-hidden /> Não precisa agora (adiar)
          </button>
          <button onClick={() => setModal("ciclo")} disabled={!selecionado}>
            <Repeat size={16} aria-hidden /> Alterar Ciclo
          </button>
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
      <div className="indicadores">
        <Cartao rotulo="Oferta atrasada" valor={contagem.atrasadas} icone={<AlarmClock size={20} />} cor={contagem.atrasadas ? "vermelho" : undefined} />
        <Cartao rotulo="Oferecer hoje" valor={contagem.hoje} icone={<CalendarClock size={20} />} />
        <Cartao rotulo="Próximos 7 dias" valor={contagem.semana} icone={<CalendarDays size={20} />} />
        <Cartao rotulo="Compraram após a oferta (mês)" valor={contagem.compraram} icone={<PackageCheck size={20} />} cor="verde" />
      </div>

      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Próxima Oferta</th>
              <th>Empresa</th>
              <th>Cidade/UF</th>
              <th>VIP</th>
              <th>Equipamento</th>
              <th>Ciclo (dias)</th>
              <th>Última Compra</th>
              <th>O que costuma comprar</th>
              <th>Última Oferta</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {(lista ?? []).map((s) => {
              const p = textoProxima(s);
              const o = ofertaDe(s.i.c);
              return (
                <tr
                  key={s.i.id}
                  className={s.i.id === selecionadoId ? "selecionada" : ""}
                  onClick={() => setSelecionadoId(s.i.id)}
                  onDoubleClick={() => acoes.contato()}
                >
                  <td>
                    {p.cor ? <span className={`pilula ${p.cor}`}>{p.texto}</span> : p.texto}
                    {s.aguardandoResposta && <div className="dica">aguardando resposta</div>}
                  </td>
                  <td>
                    <b>{s.i.c.empresa}</b>
                  </td>
                  <td>{cidadeUf(s.i.c)}</td>
                  <td>
                    <EtiquetaVip vip={s.i.c.vip} />
                  </td>
                  <td className={s.i.c.equipamento ? "" : "txt-apagado"}>{s.i.c.equipamento || "—"}</td>
                  <td title={s.cicloSugerido ? `Média entre as compras: ${s.cicloSugerido} dias` : "Só uma compra até agora"}>
                    {s.ciclo} <span className="dica">{s.origemCiclo}</span>
                  </td>
                  <td>{formatarData(s.i.c.ultimaCompra ?? s.i.ultimaCompra)}</td>
                  <td className="celula-longa" title={s.costuma}>
                    {s.costuma || "—"}
                  </td>
                  <td>{formatarData(o.ultimaOferta)}</td>
                  <td>
                    {o.resultado ? (
                      <span
                        className={`pilula ${
                          o.resultado === "Comprou" ? "pilula-verde" : o.resultado === "Adiado" ? "pilula-cinza" : "pilula-azul"
                        }`}
                      >
                        {o.resultado === "Adiado" && o.adiadoAte ? `Adiado até ${formatarDiaMes(o.adiadoAte)}` : o.resultado}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
            {lista?.length === 0 && (
              <tr>
                <td colSpan={10} className="vazio">
                  Nenhum cliente ativo com compra registrada.
                </td>
              </tr>
            )}
            {!lista && (
              <tr>
                <td colSpan={10} className="vazio">
                  Calculando os ciclos de compra…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="dica">
        O sistema sugere o ciclo pela média de dias entre as compras do cliente. Com uma compra só, usa 30 dias até haver
        mais compras. Você pode trocar por {CICLOS.join(", ")} dias em <b>Alterar Ciclo</b>.
      </p>

      {modais}
      {modal === "adiar" && selecionado && (
        <ModalAdiar
          s={selecionado}
          aoFechar={() => setModal(null)}
          aoSalvar={async (ate) => {
            await adiarOferta(selecionado.i.c, ate);
            avisar(`Oferta para ${selecionado.i.c.empresa} adiada até ${formatarData(ate)}.`);
          }}
        />
      )}
      {modal === "ciclo" && selecionado && (
        <ModalCiclo
          s={selecionado}
          aoFechar={() => setModal(null)}
          aoSalvar={async (dias) => {
            await alterarCiclo(selecionado.i.c, dias);
            avisar(dias ? `Ciclo de ${selecionado.i.c.empresa}: ${dias} dias.` : "Voltou a usar o ciclo sugerido.");
          }}
        />
      )}
    </Janela>
  );
}

function Cartao({ rotulo, valor, icone, cor }: { rotulo: string; valor: number; icone: React.ReactNode; cor?: "verde" | "vermelho" }) {
  return (
    <div className={`indicador ${cor ? `indicador-${cor}` : ""}`}>
      <div className="indicador-icone">{icone}</div>
      <div>
        <div className="numero">{valor}</div>
        <div className="rotulo">{rotulo}</div>
      </div>
    </div>
  );
}

function ModalAdiar({ s, aoFechar, aoSalvar }: { s: InfoSuprimento; aoFechar: () => void; aoSalvar: (ate: string) => Promise<void> }) {
  const [ate, setAte] = useState(somarDias(hoje(), 7));
  return (
    <Modal
      titulo={`Adiar oferta · ${s.i.c.empresa}`}
      subtitulo="O cliente não precisa agora. Quando oferecer de novo?"
      aoFechar={aoFechar}
      largura={460}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button
              className="primario"
              onClick={async () => {
                await aoSalvar(ate);
                aoFechar();
              }}
            >
              Adiar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="acoes" style={{ marginBottom: 12 }}>
        {[3, 7, 15, 30].map((d) => (
          <button key={d} onClick={() => setAte(somarDias(hoje(), d))}>
            +{d} dias
          </button>
        ))}
      </div>
      <Campo rotulo="Oferecer de novo em">
        <input type="date" value={ate} min={somarDias(hoje(), 1)} onChange={(e) => setAte(e.target.value)} />
      </Campo>
    </Modal>
  );
}

function ModalCiclo({ s, aoFechar, aoSalvar }: { s: InfoSuprimento; aoFechar: () => void; aoSalvar: (dias: number | null) => Promise<void> }) {
  const [dias, setDias] = useState<number | null>(s.i.c.cicloDias);
  return (
    <Modal
      titulo={`Alterar ciclo · ${s.i.c.empresa}`}
      subtitulo={
        s.cicloSugerido
          ? `Pela média entre as compras, o ciclo sugerido é de ${s.cicloSugerido} dias.`
          : "Este cliente tem só uma compra, então ainda não há ciclo sugerido."
      }
      aoFechar={aoFechar}
      largura={480}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button
              className="primario"
              onClick={async () => {
                await aoSalvar(dias);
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
      <div className="opcoes-ciclo">
        {CICLOS.map((d) => (
          <button key={d} className={dias === d ? "primario" : ""} onClick={() => setDias(d)}>
            {d} dias
          </button>
        ))}
        <button className={dias === null ? "primario" : ""} onClick={() => setDias(null)}>
          Usar o sugerido{s.cicloSugerido ? ` (${s.cicloSugerido})` : ""}
        </button>
      </div>
    </Modal>
  );
}
