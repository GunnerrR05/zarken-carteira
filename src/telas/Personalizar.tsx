import { useEffect, useState } from "react";
import { Check, RotateCcw, Save } from "lucide-react";
import { lerConfig, salvarConfig } from "../db/db";
import { Campo, Janela } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { TAMANHOS, TEMAS_PRONTOS, TEMA_PADRAO, aplicarTema, corValida, type PreferenciasTema } from "../lib/tema";

const FRASE_PADRAO = "Nenhum cliente esquecido.";

export function Personalizar() {
  const { avisar } = useAvisos();
  const [p, setP] = useState<PreferenciasTema | null>(null);
  const [salvo, setSalvo] = useState<PreferenciasTema | null>(null);
  const [frase, setFrase] = useState("");

  useEffect(() => {
    (async () => {
      const t = await lerConfig<PreferenciasTema>("tema", TEMA_PADRAO);
      setP(t);
      setSalvo(t);
      setFrase(await lerConfig("frase", FRASE_PADRAO));
    })();
  }, []);

  // Mostra na hora; se sair sem salvar, volta ao que estava.
  useEffect(() => {
    if (p) aplicarTema(p);
  }, [p]);
  useEffect(() => () => void (salvo && lerConfig<PreferenciasTema>("tema", TEMA_PADRAO).then(aplicarTema)), [salvo]);

  if (!p) return null;

  async function salvar() {
    if (p!.tema === "personalizado" && !corValida(p!.cor)) return avisar("A cor precisa ser no formato #RRGGBB.", "erro");
    await salvarConfig("tema", p);
    await salvarConfig("frase", frase.trim() || FRASE_PADRAO);
    setSalvo(p);
    avisar("Personalização salva.");
  }

  return (
    <Janela
      titulo="Personalizar"
      resumo="As mudanças aparecem na hora. Clique em Salvar para manter."
      largura="normal"
      acoes={
        <>
          <button className="primario" onClick={salvar}>
            <Save size={16} aria-hidden /> Salvar
          </button>
          <button
            onClick={() => {
              setP(TEMA_PADRAO);
              setFrase(FRASE_PADRAO);
            }}
          >
            <RotateCcw size={16} aria-hidden /> Voltar ao padrão
          </button>
        </>
      }
    >
      <section className="grupo">
        <h2 className="titulo-secao">Tema</h2>
        <div className="temas">
          {Object.entries(TEMAS_PRONTOS).map(([id, [nome, cor]]) => (
            <button key={id} className={`tema ${p.tema === id ? "ativo" : ""}`} onClick={() => setP({ ...p, tema: id })}>
              <span className="amostra" style={{ background: cor }}>
                {p.tema === id && <Check size={16} color="#fff" aria-hidden />}
              </span>
              {nome}
            </button>
          ))}
          <button className={`tema ${p.tema === "personalizado" ? "ativo" : ""}`} onClick={() => setP({ ...p, tema: "personalizado" })}>
            <span className="amostra" style={{ background: corValida(p.cor) ? p.cor : "#999" }}>
              {p.tema === "personalizado" && <Check size={16} color="#fff" aria-hidden />}
            </span>
            Cor própria
          </button>
        </div>
        {p.tema === "personalizado" && (
          <div className="cor-propria">
            <input type="color" value={corValida(p.cor) ? p.cor : "#4f6f8e"} onChange={(e) => setP({ ...p, cor: e.target.value })} />
            <input value={p.cor} onChange={(e) => setP({ ...p, cor: e.target.value })} style={{ maxWidth: 140 }} />
          </div>
        )}
      </section>

      <section className="grupo">
        <h2 className="titulo-secao">Tamanho da letra</h2>
        <div className="acoes">
          {Object.entries(TAMANHOS).map(([id, [nome]]) => (
            <button
              key={id}
              className={p.tamanho === id ? "primario" : ""}
              onClick={() => setP({ ...p, tamanho: id as PreferenciasTema["tamanho"] })}
            >
              {nome}
            </button>
          ))}
        </div>
      </section>

      <section className="grupo">
        <Campo rotulo="Frase do menu (aparece embaixo do nome Zarken Carteira)" largo>
          <input value={frase} maxLength={60} onChange={(e) => setFrase(e.target.value)} />
        </Campo>
      </section>
    </Janela>
  );
}
