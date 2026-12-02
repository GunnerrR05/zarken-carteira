import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

interface Confirmacao {
  titulo: string;
  texto: ReactNode;
  sim: string;
  nao: string;
  resolver: (ok: boolean) => void;
}

interface AvisosApi {
  avisar: (texto: string, tipo?: "ok" | "erro") => void;
  confirmar: (titulo: string, texto: ReactNode, sim?: string, nao?: string) => Promise<boolean>;
}

const Contexto = createContext<AvisosApi | null>(null);

export function useAvisos(): AvisosApi {
  const api = useContext(Contexto);
  if (!api) throw new Error("useAvisos fora do AvisosProvider");
  return api;
}

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<{ texto: string; tipo: "ok" | "erro" } | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const avisar = useCallback((texto: string, tipo: "ok" | "erro" = "ok") => {
    setAviso({ texto, tipo });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(null), tipo === "erro" ? 7000 : 3500);
  }, []);

  const confirmar = useCallback(
    (titulo: string, texto: ReactNode, sim = "Sim", nao = "Não") =>
      new Promise<boolean>((resolver) => setConfirmacao({ titulo, texto, sim, nao, resolver })),
    [],
  );

  const responder = (ok: boolean) => {
    confirmacao?.resolver(ok);
    setConfirmacao(null);
  };

  return (
    <Contexto.Provider value={{ avisar, confirmar }}>
      {children}
      {aviso && (
        <div className={`aviso aviso-${aviso.tipo}`} role="status" onClick={() => setAviso(null)}>
          {aviso.texto}
        </div>
      )}
      {confirmacao && (
        <div className="modal-fundo">
          <div className="modal" style={{ width: 440 }} role="alertdialog">
            <div className="modal-topo">
              <h2>{confirmacao.titulo}</h2>
            </div>
            <div className="modal-corpo">{confirmacao.texto}</div>
            <div className="modal-rodape">
              <span />
              <div className="acoes">
                <button className="primario" onClick={() => responder(true)} autoFocus>
                  {confirmacao.sim}
                </button>
                <button onClick={() => responder(false)}>{confirmacao.nao}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Contexto.Provider>
  );
}
