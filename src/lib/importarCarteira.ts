import { gravarClientes, listarClientes, type Cliente } from "../db/db";
import { hoje } from "./datas";
import { dataExcel, lerPlanilha, linhasDaAba, texto, type Linha } from "./excel";
import { normalizar, somenteDigitos } from "./texto";

/**
 * Importa a planilha da carteira (aba CLIENTES), no formato de
 * "carteira_inicial_GO_DF.xlsx". Clientes já cadastrados (mesmo CNPJ/CPF,
 * ou mesmo nome quando não há documento) são atualizados, não duplicados.
 */

const COLUNAS_OBRIGATORIAS = ["Empresa", "CNPJ/CPF", "Telefone principal (WhatsApp)", "Situação"];

export interface ResultadoCarteira {
  novos: number;
  atualizados: number;
  ignorados: number;
}

function valor(linha: Linha, coluna: string): unknown {
  return linha[coluna];
}

function simNao(v: unknown): boolean {
  return normalizar(v) === "SIM";
}

function segmento(v: unknown): { segmento: string; segmentoOutro: string } {
  const s = texto(v).toUpperCase();
  if (!s) return { segmento: "", segmentoOutro: "" };
  const conhecidos = ["COMUNICAÇÃO VISUAL", "SUBLIMAÇÃO", "DTG", "DTF", "UV"];
  const achado = conhecidos.find((k) => normalizar(k) === normalizar(s));
  return achado ? { segmento: achado, segmentoOutro: "" } : { segmento: "OUTROS", segmentoOutro: texto(v) };
}

export async function importarCarteira(arquivo: File): Promise<ResultadoCarteira> {
  const livro = await lerPlanilha(arquivo);
  const nomeAba = livro.SheetNames.find((n) => normalizar(n) === "CLIENTES") ?? livro.SheetNames[0];
  const linhas = linhasDaAba(livro, nomeAba);
  if (linhas.length === 0) throw new Error("A planilha não tem clientes.");

  const faltando = COLUNAS_OBRIGATORIAS.filter((c) => !(c in linhas[0]));
  if (faltando.length) {
    throw new Error(`A aba "${nomeAba}" não tem as colunas: ${faltando.join(", ")}.`);
  }

  const existentes = await listarClientes();
  const porDocumento = new Map(existentes.filter((c) => c.cnpjCpf).map((c) => [somenteDigitos(c.cnpjCpf), c]));
  const porNome = new Map(existentes.map((c) => [normalizar(c.empresa), c]));

  const resultado: ResultadoCarteira = { novos: 0, atualizados: 0, ignorados: 0 };
  const dia = hoje();
  /** Clientes que vão ser gravados (novos sem id; existentes com id). */
  const gravar = new Set<Cliente>();

  {
    for (const l of linhas) {
      const empresa = texto(valor(l, "Empresa"));
      if (!empresa) {
        resultado.ignorados++;
        continue;
      }
      const cnpjCpf = texto(valor(l, "CNPJ/CPF"));
      const situacao = normalizar(valor(l, "Situação"));
      const tipoDoc = normalizar(valor(l, "Tipo"));

      const dados: Omit<Cliente, "id" | "dataCadastro" | "proximoContato" | "ultimaInteracao" | "ultimaCompra" | "cicloDias"> = {
        empresa,
        razaoSocial: texto(valor(l, "Razão social")),
        cnpjCpf,
        tipoDocumento: tipoDoc === "CNPJ" || tipoDoc === "CPF" ? tipoDoc : "",
        matrizFilial: texto(valor(l, "Matriz/Filial")),
        grupo: texto(valor(l, "Grupo")),
        contatoNome: texto(valor(l, "Nome da pessoa")),
        telefone: somenteDigitos(valor(l, "Telefone principal (WhatsApp)")),
        telefone2: somenteDigitos(valor(l, "Telefone 2")),
        cidade: texto(valor(l, "Cidade")),
        uf: texto(valor(l, "UF")).toUpperCase(),
        vip: simNao(valor(l, "VIP")),
        equipamento: texto(valor(l, "Equipamento")),
        ...segmento(valor(l, "Segmento")),
        interesseEquipamento: simNao(valor(l, "Interesse em equipamento")),
        observacoes: texto(valor(l, "Observações")),
        arquivado: 0,
        situacaoInicial: situacao === "ATIVO" ? "ATIVO" : situacao === "INATIVO" ? "INATIVO" : "",
        registroData: dataExcel(valor(l, "Últ. registro CRM")),
      };

      const doc = somenteDigitos(cnpjCpf);
      const existente = (doc && porDocumento.get(doc)) || porNome.get(normalizar(empresa));
      if (existente) {
        // Não apaga o que a Anna já preencheu no sistema se a planilha vier em branco.
        const registroAnterior = existente.registroData;
        const arquivado = existente.arquivado;
        for (const [k, v] of Object.entries(dados) as [keyof typeof dados, unknown][]) {
          if (v !== "" && v !== null) (existente as unknown as Record<string, unknown>)[k] = v;
        }
        existente.arquivado = arquivado;
        if (registroAnterior && (!dados.registroData || registroAnterior > dados.registroData)) {
          existente.registroData = registroAnterior;
        }
        if (!gravar.has(existente)) resultado.atualizados++;
        gravar.add(existente);
      } else {
        const novo: Cliente = {
          ...dados,
          dataCadastro: dia,
          proximoContato: null,
          ultimaInteracao: null,
          ultimaCompra: null,
          cicloDias: null,
        };
        if (doc) porDocumento.set(doc, novo);
        porNome.set(normalizar(empresa), novo);
        gravar.add(novo);
        resultado.novos++;
      }
    }
  }

  await gravarClientes([...gravar]);
  return resultado;
}
