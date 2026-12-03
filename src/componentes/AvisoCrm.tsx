import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { lerConfig, salvarConfig } from "../db/db";
import { Modal } from "./Janela";
import { carregarCrms, textoFaltam, VALIDADE_CRM, type InfoCrm } from "../lib/crm";
import { formatarData, hoje } from "../lib/datas";

/**
 * Uma vez por dia (ao abrir o app, ou na virada do dia com ele aberto): se há CRM
 * vencendo (dia 80 ao 90), mostra uma notificação do Windows e uma janela com a lista.
 */
export function AvisoCrm() {
  const [lista, setLista] = useState<InfoCrm[]>([]);
  const navegar = useNavigate();

  useEffect(() => {
    let ativo = true;
    async function conferir() {
      const dia = hoje();
      if ((await lerConfig<string>("avisoCrmDia", "")) === dia) return;
      const vencendo = (await carregarCrms(dia)).filter((i) => i.estado === "vencendo");
      if (!vencendo.length || !ativo) return;
      await salvarConfig("avisoCrmDia", dia);
      try {
        if ("Notification" in window && Notification.permission === "granted") {
          const n = vencendo.length;
          new Notification("Zarken Carteira · Registro CRM", {
            body:
              n === 1
                ? `${vencendo[0].nome}: ${textoFaltam(vencendo[0]).toLowerCase()} para registrar o CRM de novo.`
                : `${n} CRMs vencendo. O primeiro: ${vencendo[0].nome} (${textoFaltam(vencendo[0]).toLowerCase()}).`,
          });
        }
      } catch {
        /* sem notificação do sistema: fica só a janela */
      }
      setLista(vencendo);
    }
    conferir();
    const timer = window.setInterval(conferir, 30 * 60_000);
    return () => {
      ativo = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!lista.length) return null;
  const fechar = () => setLista([]);
  return (
    <Modal
      titulo="Registrar o CRM de novo"
      subtitulo={`Estes CRMs vencem em breve. Depois de ${VALIDADE_CRM} dias o cliente fica livre para outro consultor.`}
      aoFechar={fechar}
      largura={560}
      rodape={
        <>
          <button
            onClick={() => {
              fechar();
              navegar("/crm");
            }}
          >
            Abrir Registro CRM
          </button>
          <button className="primario" onClick={fechar}>
            Ok, entendi
          </button>
        </>
      }
    >
      <div className="lista-alerta">
        {lista.map((i) => (
          <div key={i.id} className="linha-decisao">
            <ClipboardCheck size={18} aria-hidden />
            <div style={{ flex: 1 }}>
              <b>{i.nome}</b>
              <div className="dica">
                Registrado em {formatarData(i.r.data)} · vence em {formatarData(i.vence)}
              </div>
            </div>
            <span className={`pilula ${i.faltam <= 3 ? "pilula-vermelha" : "pilula-laranja"}`}>{textoFaltam(i)}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
