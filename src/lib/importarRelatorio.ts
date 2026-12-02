import {
  adicionarImportacao,
  atualizarCliente,
  chavesImportadas,
  completarSkus,
  digitalNome,
  gravarVendas,
  excluirVenda,
  listarClientes,
  listarVendasManuais,
  mapaVinculos,
  somarPendencias,
  type Cliente,
  type DataISO,
  type Importacao,
  type Pendencia,
  type Venda,
} from "../db/db";
import { digital } from "./cofre";
import { agoraTexto } from "./datas";
import { dataExcel, lerPlanilha, linhasDaAba, numero, texto, type Linha } from "./excel";
import { mudancasDaCompra } from "./acoes";
import { normalizar } from "./texto";

/**
 * Importa o relatório de vendas (.xlsx do sistema da empresa, aba Planilha1).
 * - Todas as linhas contam na meta (o TP MOVTO é ignorado).
 * - Linha que já foi importada não é somada de novo.
 * - O relatório é sempre o certo: nomes sem cliente viram pendências para a Anna decidir.
 */

const OBRIGATORIAS = ["EMISSÃO NF", "CLIENTE", "TOTAL LIQUIDO"];

export interface ResultadoRelatorio {
  importacao: Importacao;
  clientesAtualizados: number;
  pendenciasNovas: number;
  linhasSemData: number;
  /** Compras registradas à mão (dentro do período do relatório) que saíram da meta: o relatório já traz. */
  manuaisSubstituidas: { cliente: string; data: string; total: number }[];
}

type Progresso = (etapa: string, feito: number, total: number) => void;

function acharAba(livro: Awaited<ReturnType<typeof lerPlanilha>>): string {
  const comCabecalho = livro.SheetNames.find((nome) => {
    const linhas = linhasDaAba(livro, nome);
    return linhas.length > 0 && OBRIGATORIAS.every((c) => c in linhas[0]);
  });
  if (!comCabecalho) {
    throw new Error(`Não achei a aba das vendas. O relatório precisa ter as colunas: ${OBRIGATORIAS.join(", ")}.`);
  }
  return comCabecalho;
}

function montarVenda(l: Linha): Omit<Venda, "id" | "clienteId" | "importacaoId" | "manual" | "chave"> | null {
  const data = dataExcel(l["EMISSÃO NF"]);
  const nome = texto(l["CLIENTE"]);
  if (!data || !nome) return null;
  return {
    nomeRelatorio: nome,
    data,
    filial: texto(l["EMPRESA"]),
    notaFiscal: texto(l["NOTA FISCAL"]),
    codItem: texto(l["CÓD ITEM"]),
    sku: texto(l["SKU"]),
    descricao: texto(l["DESCRIÇÃO"]),
    tipo: texto(l["TIPO"]).toUpperCase() || "OUTRO",
    linha: texto(l["LINHA"]),
    quantidade: numero(l["EXPEDIDA"]),
    medidaTotal: numero(l["MED.TOT"]),
    total: numero(l["TOTAL LIQUIDO"]),
    cidade: texto(l["CIDADE"]),
    uf: texto(l["UF"]).toUpperCase(),
  };
}

export async function importarRelatorio(arquivo: File, aoProgredir: Progresso): Promise<ResultadoRelatorio> {
  aoProgredir("Lendo a planilha", 0, 1);
  const livro = await lerPlanilha(arquivo);
  const linhas = linhasDaAba(livro, acharAba(livro));

  // 1. Monta as vendas e a "identidade" de cada linha.
  //    A coluna PEDIDO vem vazia, então a linha é identificada por
  //    data + filial + NF + item + cliente + quantidade + valor (+ ordem, se repetir no mesmo arquivo).
  const vistas = new Map<string, number>();
  const candidatas: { venda: Omit<Venda, "id">; chaveTexto: string }[] = [];
  let linhasSemData = 0;
  for (const l of linhas) {
    const v = montarVenda(l);
    if (!v) {
      linhasSemData++;
      continue;
    }
    const base = [v.data, v.filial, v.notaFiscal, v.codItem, normalizar(v.nomeRelatorio), v.quantidade, v.total.toFixed(2)].join("|");
    const ordem = (vistas.get(base) ?? 0) + 1;
    vistas.set(base, ordem);
    const chave = `${base}#${ordem}`;
    candidatas.push({ venda: { ...v, chave, clienteId: null, importacaoId: null, manual: 0 }, chaveTexto: chave });
  }
  if (candidatas.length === 0) throw new Error("O relatório não tem nenhuma venda com data e cliente.");

  // 2. Separa o que já foi importado antes.
  const jaImportadas = await chavesImportadas();
  const novas: { venda: Omit<Venda, "id">; chaveDigital: string }[] = [];
  /** Linhas repetidas: guarda o SKU para completar vendas antigas que não tinham. */
  const skuDasRepetidas = new Map<string, string>();
  let repetidas = 0;
  for (let i = 0; i < candidatas.length; i++) {
    const chaveDigital = await digital(candidatas[i].chaveTexto);
    if (jaImportadas.has(chaveDigital)) {
      repetidas++;
      if (candidatas[i].venda.sku) skuDasRepetidas.set(chaveDigital, candidatas[i].venda.sku!);
    }
    else {
      jaImportadas.add(chaveDigital);
      novas.push({ venda: candidatas[i].venda, chaveDigital });
    }
    if (i % 1000 === 0) aoProgredir("Conferindo linhas repetidas", i, candidatas.length);
  }

  // 3. Liga cada nome do relatório a um cliente (vínculo salvo ou mesmo nome da carteira).
  const clientes = await listarClientes();
  const porNomeCarteira = new Map(clientes.map((c) => [normalizar(c.empresa), c.id!]));
  const vinculos = await mapaVinculos();
  const clienteDoNome = new Map<string, number | null>();
  for (const { venda } of novas) {
    const n = normalizar(venda.nomeRelatorio);
    if (clienteDoNome.has(n)) continue;
    const vinculado = vinculos.get(await digitalNome(venda.nomeRelatorio));
    clienteDoNome.set(n, vinculado ?? porNomeCarteira.get(n) ?? null);
  }
  for (const n of novas) n.venda.clienteId = clienteDoNome.get(normalizar(n.venda.nomeRelatorio)) ?? null;

  // 4. Registra a importação e grava as vendas novas.
  const datas = candidatas.map((c) => c.venda.data).sort();
  const importacao: Omit<Importacao, "id"> = {
    importadoEm: agoraTexto(),
    arquivo: arquivo.name,
    periodoInicio: datas[0] ?? null,
    periodoFim: datas[datas.length - 1] ?? null,
    linhasNovas: novas.length,
    linhasRepetidas: repetidas,
    valorNovo: novas.reduce((s, n) => s + n.venda.total, 0),
  };
  const importacaoId = await adicionarImportacao(importacao);
  for (const n of novas) n.venda.importacaoId = importacaoId;
  await gravarVendas(novas, (feitas) => aoProgredir("Gravando vendas (criptografadas)", feitas, novas.length));
  // Vendas importadas antes de o app guardar o SKU: completa com o código das linhas repetidas.
  aoProgredir("Completando códigos dos produtos", 0, 1);
  await completarSkus(skuDasRepetidas);

  // 4b. O relatório é sempre o certo: compra registrada à mão com data dentro do período dele
  //     sai da meta (ele já traz essa venda), para não somar duas vezes.
  const manuaisSubstituidas: ResultadoRelatorio["manuaisSubstituidas"] = [];
  if (importacao.periodoInicio && importacao.periodoFim) {
    for (const m of await listarVendasManuais()) {
      if (m.data < importacao.periodoInicio || m.data > importacao.periodoFim) continue;
      await excluirVenda(m.id!);
      manuaisSubstituidas.push({ cliente: m.nomeRelatorio, data: m.data, total: m.total });
    }
  }

  // 5. Atualiza a última compra (e o registro de 90 dias) dos clientes que compraram.
  const ultimaPorCliente = new Map<number, DataISO>();
  for (const { venda } of novas) {
    if (venda.clienteId === null) continue;
    const atual = ultimaPorCliente.get(venda.clienteId);
    if (!atual || venda.data > atual) ultimaPorCliente.set(venda.clienteId, venda.data);
  }
  const porId = new Map(clientes.map((c) => [c.id!, c] as [number, Cliente]));
  let clientesAtualizados = 0;
  for (const [id, data] of ultimaPorCliente) {
    const c = porId.get(id);
    if (!c) continue;
    const mudancas = mudancasDaCompra(c, data);
    if (Object.keys(mudancas).length) {
      await atualizarCliente(id, mudancas);
      clientesAtualizados++;
    }
  }

  // 6. Nomes sem cliente viram pendências (a Anna escolhe: adicionar ou vincular).
  const pendencias = new Map<string, Pendencia>();
  for (const { venda } of novas) {
    if (venda.clienteId !== null) continue;
    const n = normalizar(venda.nomeRelatorio);
    const p = pendencias.get(n) ?? {
      nomeRelatorio: venda.nomeRelatorio,
      cidade: venda.cidade,
      uf: venda.uf,
      linhas: 0,
      total: 0,
      ultimaCompra: venda.data,
    };
    p.linhas++;
    p.total += venda.total;
    if (venda.data > p.ultimaCompra) {
      p.ultimaCompra = venda.data;
      p.cidade = venda.cidade || p.cidade;
      p.uf = venda.uf || p.uf;
    }
    pendencias.set(n, p);
  }
  aoProgredir("Separando nomes sem cliente", 0, 1);
  await somarPendencias([...pendencias.values()]);

  return {
    importacao: { ...importacao, id: importacaoId },
    clientesAtualizados,
    pendenciasNovas: pendencias.size,
    linhasSemData,
    manuaisSubstituidas,
  };
}
