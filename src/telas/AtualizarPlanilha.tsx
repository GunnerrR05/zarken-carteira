import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { Janela } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { importarCarteira, type ResultadoCarteira } from "../lib/importarCarteira";

/**
 * Atualizar Planilha: para quando a gerente manda vários clientes de uma vez.
 * Só acrescenta os clientes novos; quem já está na carteira não muda nada.
 */
export function AtualizarPlanilha() {
  const { avisar } = useAvisos();
  const [resultado, setResultado] = useState<ResultadoCarteira | null>(null);
  const [arquivo, setArquivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function escolher(a: File | undefined) {
    if (!a) return;
    setOcupado(true);
    setResultado(null);
    try {
      const r = await importarCarteira(a, { somenteNovos: true });
      setResultado(r);
      setArquivo(a.name);
      avisar(r.novos ? `${r.novos} ${r.novos === 1 ? "cliente novo adicionado" : "clientes novos adicionados"}.` : "Nenhum cliente novo no arquivo.");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível ler a planilha.", "erro");
    } finally {
      setOcupado(false);
    }
  }

  const contar = (motivo: string) => resultado?.pulados.filter((p) => p.motivo === motivo).length ?? 0;

  return (
    <Janela titulo="Atualizar Planilha" resumo="Acrescentar clientes novos sem mexer na carteira" largura="normal">
      <p>
        Use quando receber uma lista de clientes (por exemplo, da gerente) no mesmo formato da planilha da carteira. O
        app <b>só acrescenta os clientes novos</b>. Quem já está na carteira (mesmo CNPJ/CPF, ou mesmo nome quando não
        há documento) é pulado e <b>não muda nada</b>.
      </p>
      <p className="dica">
        Para alterar dados de clientes que já existem, use <b>Importar Planilha</b>.
      </p>

      <label className={`botao-arquivo ${ocupado ? "desativado" : ""}`}>
        <FilePlus2 size={16} aria-hidden /> {ocupado ? "Atualizando…" : "Escolher arquivo…"}
        <input
          type="file"
          accept=".xlsx,.xls"
          disabled={ocupado}
          onChange={(e) => {
            escolher(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>

      {resultado && (
        <div className="resultado">
          <div className="dica">{arquivo}</div>
          <div>
            <b>{resultado.novos}</b> {resultado.novos === 1 ? "cliente novo adicionado" : "clientes novos adicionados"}
          </div>
          <div>
            <b>{contar("já estava na carteira")}</b>{" "}
            {contar("já estava na carteira") === 1 ? "já estava na carteira (não mudou)" : "já estavam na carteira (não mudaram)"}
          </div>
          {contar("estava arquivado") > 0 && (
            <div>
              <b>{contar("estava arquivado")}</b>{" "}
              {contar("estava arquivado") === 1 ? "estava arquivado (continua arquivado)" : "estavam arquivados (continuam arquivados)"}
            </div>
          )}
          {contar("repetido no arquivo") > 0 && (
            <div>
              <b>{contar("repetido no arquivo")}</b>{" "}
              {contar("repetido no arquivo") === 1 ? "linha repetida no arquivo" : "linhas repetidas no arquivo"}
            </div>
          )}
          {resultado.ignorados > 0 && (
            <div>
              <b>{resultado.ignorados}</b> linhas sem nome de empresa (ignoradas)
            </div>
          )}

          {resultado.adicionados.length > 0 && (
            <details open={resultado.adicionados.length <= 30}>
              <summary>Clientes adicionados</summary>
              <ul className="lista-nomes">
                {resultado.adicionados.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          )}
          {resultado.pulados.length > 0 && (
            <details open={resultado.pulados.length <= 30}>
              <summary>Clientes pulados</summary>
              <ul className="lista-nomes">
                {resultado.pulados.map((p, k) => (
                  <li key={`${p.empresa}-${k}`}>
                    {p.empresa}{" "}
                    <span
                      className={`pilula ${
                        p.motivo === "estava arquivado" ? "pilula-laranja" : p.motivo === "repetido no arquivo" ? "pilula-cinza" : "pilula-azul"
                      }`}
                    >
                      {p.motivo}
                    </span>
                  </li>
                ))}
              </ul>
              {contar("estava arquivado") > 0 && (
                <p className="dica">
                  Para trazer de volta um cliente arquivado: Carteira → marque "Mostrar arquivados" → selecione →
                  Desarquivar.
                </p>
              )}
            </details>
          )}
        </div>
      )}
    </Janela>
  );
}
