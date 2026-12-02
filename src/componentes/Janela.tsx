import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

interface Props {
  titulo: string;
  resumo?: ReactNode;
  children: ReactNode;
  /** Botões à esquerda do rodapé. O botão Fechar fica sempre à direita. */
  acoes?: ReactNode;
  largura?: "normal" | "larga";
}

/** Moldura padrão de cada tela: título, conteúdo e rodapé com Fechar. */
export function Janela({ titulo, resumo, children, acoes, largura = "larga" }: Props) {
  const navegar = useNavigate();
  return (
    <div className={`janela janela-${largura}`}>
      <header className="janela-topo">
        <h1>{titulo}</h1>
        {resumo && <div className="janela-resumo">{resumo}</div>}
      </header>
      <div className="janela-corpo">{children}</div>
      <footer className="janela-rodape">
        <div className="acoes">{acoes}</div>
        <button onClick={() => navegar("/")}>Fechar</button>
      </footer>
    </div>
  );
}

interface ModalProps {
  titulo: string;
  subtitulo?: ReactNode;
  children: ReactNode;
  rodape: ReactNode;
  aoFechar: () => void;
  largura?: number;
}

export function Modal({ titulo, subtitulo, children, rodape, aoFechar, largura = 520 }: ModalProps) {
  return (
    <div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="modal" style={{ width: largura }} role="dialog" aria-label={titulo}>
        <div className="modal-topo">
          <div>
            <h2>{titulo}</h2>
            {subtitulo && <div className="modal-subtitulo">{subtitulo}</div>}
          </div>
          <button className="botao-x" onClick={aoFechar} aria-label="Fechar">
            ×
          </button>
        </div>
        <div className="modal-corpo">{children}</div>
        <div className="modal-rodape">{rodape}</div>
      </div>
    </div>
  );
}

export function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="grupo">
      <legend>{titulo}</legend>
      {children}
    </fieldset>
  );
}

export function Campo({ rotulo, children, largo }: { rotulo: string; children: ReactNode; largo?: boolean }) {
  return (
    <label className={`campo${largo ? " campo-largo" : ""}`}>
      <span>{rotulo}</span>
      {children}
    </label>
  );
}
