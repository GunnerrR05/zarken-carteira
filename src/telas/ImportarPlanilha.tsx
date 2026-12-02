import { useState } from "react";
import { Janela } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { importarCarteira, type ResultadoCarteira } from "../lib/importarCarteira";

export function ImportarPlanilha() {
  const { avisar } = useAvisos();
  const [resultado, setResultado] = useState<ResultadoCarteira | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setOcupado(true);
    setResultado(null);
    try {
      const r = await importarCarteira(arquivo);
      setResultado(r);
      avisar("Planilha importada.");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Não foi possível ler a planilha.", "erro");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Janela titulo="Importar Planilha da Carteira" largura="normal">
      <p>
        Escolha a planilha da carteira (.xlsx) no mesmo formato da <b>carteira_inicial_GO_DF.xlsx</b>, aba{" "}
        <b>CLIENTES</b>. Clientes que já existem (mesmo CNPJ/CPF ou mesmo nome) são atualizados, não duplicados. O
        que já foi registrado no sistema (contatos, histórico, compras) não é apagado.
      </p>
      <p className="dica">
        O relatório de vendas é importado na tela <b>Metas e Vendas</b>.
      </p>

      <label className="botao-arquivo">
        {ocupado ? "Importando…" : "Escolher planilha…"}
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
          <div>
            <b>{resultado.novos}</b> clientes novos
          </div>
          <div>
            <b>{resultado.atualizados}</b> clientes atualizados
          </div>
          {resultado.ignorados > 0 && (
            <div>
              <b>{resultado.ignorados}</b> linhas sem nome de empresa (ignoradas)
            </div>
          )}
        </div>
      )}
    </Janela>
  );
}
