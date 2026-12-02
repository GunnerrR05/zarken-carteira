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
        Escolha a planilha da carteira (.xlsx). Servem a planilha inicial (<b>carteira_inicial_GO_DF.xlsx</b>) e a
        planilha que o app gera em <b>Carteira → Exportar Excel</b>: dá para exportar, editar no Excel (inclusive
        acrescentar clientes em novas linhas) e importar de volta. Clientes que já existem (mesmo CNPJ/CPF ou mesmo
        nome) são atualizados, não duplicados. Célula vazia não apaga o que já está no sistema, e o que já foi
        registrado no app (contatos, histórico, compras) não é apagado.
      </p>
      <p className="dica">
        O relatório de vendas é importado na tela <b>Metas e Vendas</b>. Para só acrescentar clientes novos (sem mudar
        os que já existem), use <b>Atualizar Planilha</b>.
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
            <b>{resultado.novos}</b> {resultado.novos === 1 ? "cliente novo" : "clientes novos"}
          </div>
          <div>
            <b>{resultado.atualizados}</b> {resultado.atualizados === 1 ? "cliente atualizado" : "clientes atualizados"}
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
