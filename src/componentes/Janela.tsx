import type { ReactNode } from "react";

interface Props {
  titulo: string;
  resumo?: ReactNode;
  children: ReactNode;
  /** Barra de botões logo abaixo do título. */
  acoes?: ReactNode;
  largura?: "normal" | "larga";
}

/** Moldura padrão de cada página: título, resumo, barra de ações e conteúdo. */
export function Janela({ titulo, resumo, children, acoes, largura = "larga" }: Props) {
  return (
    <div className={`pagina pagina-${largura}`}>
      <header className="cabecalho-pagina">
        <h1>{titulo}</h1>
        {resumo && <p>{resumo}</p>}
      </header>
      {acoes && <div className="barra-acoes">{acoes}</div>}
      <div className="pagina-corpo">{children}</div>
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
