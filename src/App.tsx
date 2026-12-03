import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db, pedirArmazenamentoPermanente } from "./db/db";
import { bloquearDados } from "./lib/seguranca";
import { AvisosProvider } from "./componentes/Avisos";
import { Acesso } from "./telas/Acesso";
import { Lateral } from "./componentes/Lateral";
import { Lembretes } from "./componentes/Lembretes";
import { AvisoCrm } from "./componentes/AvisoCrm";
import { RegistroCrmTela } from "./telas/RegistroCrm";
import { ImportarPlanilha } from "./telas/ImportarPlanilha";
import { AtualizarPlanilha } from "./telas/AtualizarPlanilha";
import { ListarCarteira } from "./telas/ListarCarteira";
import { CadastrarCliente } from "./telas/CadastrarCliente";
import { BuscarCliente } from "./telas/BuscarCliente";
import { PainelDoDia } from "./telas/PainelDoDia";
import { EmConstrucao } from "./telas/EmConstrucao";
import { MetasVendas } from "./telas/MetasVendas";
import { Reativacao } from "./telas/Reativacao";
import { Suprimentos } from "./telas/Suprimentos";
import { FollowUps } from "./telas/FollowUps";
import { Dashboard } from "./telas/Dashboard";
import { Mensagens } from "./telas/Mensagens";
import { Agenda } from "./telas/Agenda";
import { BackupTela } from "./telas/Backup";
import { Personalizar } from "./telas/Personalizar";
import { Configuracoes } from "./telas/Configuracoes";
import { backupAutomatico, estadoNuvem } from "./lib/backup";
import { aplicarTema, TEMA_PADRAO, type PreferenciasTema } from "./lib/tema";
import { lerConfig } from "./db/db";
import { hoje } from "./lib/datas";

interface Sessao {
  bloquear: () => void;
  frase: string;
  statusBackup: string;
}

const SessaoContexto = createContext<Sessao>({ bloquear: () => {}, frase: "", statusBackup: "" });
export const useSessao = () => useContext(SessaoContexto);

export function App() {
  const [liberado, setLiberado] = useState(false);
  const bloquear = useCallback(() => {
    bloquearDados();
    setLiberado(false);
  }, []);

  const config = useLiveQuery(async () => {
    const itens = await db.configuracoes.bulkGet(["frase", "bloqueioAutomaticoMin", "ultimoBackupNuvem"]);
    return {
      frase: (itens[0]?.valor as string) || "Nenhum cliente esquecido.",
      bloqueioMin: (itens[1]?.valor as number) || 0,
      ultimoBackupNuvem: (itens[2]?.valor as string) || "",
      nuvem: await estadoNuvem(),
    };
  });

  useEffect(() => {
    pedirArmazenamentoPermanente();
    lerConfig<PreferenciasTema>("tema", TEMA_PADRAO).then(aplicarTema);
  }, []);

  // Backup automático na nuvem: ao entrar (1x por dia) e ao fechar/minimizar.
  useEffect(() => {
    if (!liberado) return;
    backupAutomatico("abrir");
    const aoSair = () => {
      if (document.visibilityState === "hidden") backupAutomatico("fechar");
    };
    document.addEventListener("visibilitychange", aoSair);
    return () => document.removeEventListener("visibilitychange", aoSair);
  }, [liberado]);

  // Atalho Ctrl+L para bloquear.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        bloquear();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [bloquear]);

  // Bloqueio automático por tempo parado (só se ela ligar nas Configurações).
  useEffect(() => {
    if (!liberado || !config?.bloqueioMin) return;
    let timer = window.setTimeout(bloquear, config.bloqueioMin * 60_000);
    const reiniciar = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(bloquear, config.bloqueioMin * 60_000);
    };
    const eventos = ["mousemove", "keydown", "mousedown", "wheel"];
    eventos.forEach((ev) => window.addEventListener(ev, reiniciar));
    return () => {
      window.clearTimeout(timer);
      eventos.forEach((ev) => window.removeEventListener(ev, reiniciar));
    };
  }, [liberado, config?.bloqueioMin, bloquear]);

  const ultimo = config?.ultimoBackupNuvem ?? "";
  const hojeTexto = hoje();
  const statusBackup =
    config?.nuvem === "sem-pasta" || !config
      ? "Backup na nuvem: não configurado"
      : config.nuvem === "sem-permissao"
        ? "Backup na nuvem: reconectar a pasta"
        : ultimo.slice(0, 10) === hojeTexto
          ? `Backup na nuvem: em dia (${ultimo.slice(11, 16)})`
          : `Backup na nuvem: ${ultimo ? ultimo.slice(0, 10).split("-").reverse().join("/") : "nunca"}`;

  return (
    <AvisosProvider>
      {!liberado ? (
        <Acesso aoLiberar={() => setLiberado(true)} />
      ) : (
        <SessaoContexto.Provider value={{ bloquear, frase: config?.frase ?? "", statusBackup }}>
          <HashRouter>
            <div className="estrutura">
              <Lateral />
              <main className="conteudo">
                <Routes>
                  <Route path="/" element={<PainelDoDia />} />
                  <Route path="/cadastrar" element={<CadastrarCliente />} />
                  <Route path="/editar/:id" element={<CadastrarCliente />} />
                  <Route path="/buscar" element={<BuscarCliente />} />
                  <Route path="/carteira" element={<ListarCarteira />} />
                  <Route path="/crm" element={<RegistroCrmTela />} />
                  <Route path="/importar" element={<ImportarPlanilha />} />
                  <Route path="/atualizar" element={<AtualizarPlanilha />} />
                  <Route path="/metas" element={<MetasVendas />} />
                  <Route path="/reativacao" element={<Reativacao />} />
                  <Route path="/suprimentos" element={<Suprimentos />} />
                  <Route path="/followups" element={<FollowUps />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/mensagens" element={<Mensagens />} />
                  <Route path="/agenda" element={<Agenda />} />
                  <Route path="/backup" element={<BackupTela />} />
                  <Route path="/personalizar" element={<Personalizar />} />
                  <Route path="/configuracoes" element={<Configuracoes />} />
                  <Route path="*" element={<EmConstrucao />} />
                </Routes>
              </main>
            </div>
            <Lembretes />
            <AvisoCrm />
          </HashRouter>
        </SessaoContexto.Provider>
      )}
    </AvisosProvider>
  );
}
