import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { listarClientes, listarCompromissos, salvarCompromisso, type Compromisso } from "../db/db";
import { Modal } from "./Janela";
import { formatarData, hoje, somarDias } from "../lib/datas";

/** Hora em que o lembrete deve aparecer (sem hora marcada, conta a partir das 08:00). */
function horaDoAviso(c: Compromisso): Date {
  const [a, m, d] = c.data.split("-").map(Number);
  const [h, min] = (c.hora || "08:00").split(":").map(Number);
  return new Date(new Date(a, m - 1, d, h, min).getTime() - (c.lembreteMin ?? 0) * 60_000);
}

/** Confere a agenda a cada 30 segundos e avisa os compromissos (com o app aberto). */
export function Lembretes() {
  const [avisos, setAvisos] = useState<{ c: Compromisso; cliente: string }[]>([]);

  useEffect(() => {
    let ativo = true;
    async function conferir() {
      const lista = await listarCompromissos(hoje(), somarDias(hoje(), 2));
      const agora = new Date();
      const vencidos = lista.filter(
        (c) => c.status === "Agendado" && c.lembreteMin !== null && !c.avisado && horaDoAviso(c) <= agora,
      );
      if (!vencidos.length || !ativo) return;
      const nomes = new Map((await listarClientes()).map((x) => [x.id!, x.empresa]));
      for (const c of vencidos) {
        await salvarCompromisso({ ...c, avisado: true });
        const cliente = c.clienteId ? nomes.get(c.clienteId) ?? "" : "";
        try {
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification(`Zarken Carteira · ${c.hora || "Hoje"}`, { body: [c.titulo, cliente].filter(Boolean).join(" — ") });
          }
        } catch {
          /* sem notificação do sistema: fica só o aviso na tela */
        }
      }
      setAvisos((atuais) => [
        ...atuais,
        ...vencidos.map((c) => ({ c, cliente: c.clienteId ? nomes.get(c.clienteId) ?? "" : "" })),
      ]);
    }
    conferir();
    const timer = window.setInterval(conferir, 30_000);
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
    return () => {
      ativo = false;
      window.clearInterval(timer);
    };
  }, []);

  if (!avisos.length) return null;
  return (
    <Modal
      titulo="Lembrete da agenda"
      aoFechar={() => setAvisos([])}
      largura={460}
      rodape={
        <>
          <span />
          <button className="primario" onClick={() => setAvisos([])}>
            Ok, entendi
          </button>
        </>
      }
    >
      <div className="lista-alerta">
        {avisos.map(({ c, cliente }) => (
          <div key={c.id} className="linha-decisao">
            <Bell size={18} aria-hidden />
            <div style={{ flex: 1 }}>
              <b>{c.titulo}</b>
              <div className="dica">
                {formatarData(c.data)} {c.hora || "(dia inteiro)"}
                {cliente && ` · ${cliente}`}
                {c.local && ` · ${c.local}`}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
