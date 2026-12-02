import { gravarClientes, listarClientes, type Cliente } from "../db/db";
import { hoje, lerDataDigitada, somarDias } from "./datas";
import { dataExcel, exportarExcel, lerPlanilha, linhasDaAba, texto, type Linha } from "./excel";
import { mudancasDaCompra } from "./acoes";
import { normalizar, somenteDigitos } from "./texto";
import { VALIDADE_REGISTRO } from "./regras";

/**
 * Importa a planilha da carteira. Aceita os dois formatos:
 *  - a planilha inicial ("carteira_inicial_GO_DF.xlsx", aba CLIENTES);
 *  - a planilha que o próprio app exporta em Carteira → Exportar Excel
 *    (assim dá para exportar, editar no Excel e importar de volta).
 * Clientes já cadastrados (mesmo CNPJ/CPF, ou mesmo nome quando não há documento)
 * são atualizados, não duplicados. Só mudam os campos que vêm na planilha e
 * estão preenchidos: célula vazia não apaga o que já está no sistema.
 */

/** Cada campo e os nomes de coluna aceitos (o primeiro é o nome oficial). */
export const COLUNAS = {
  empresa: ["Empresa"],
  razaoSocial: ["Razão social"],
  cnpjCpf: ["CNPJ/CPF"],
  contatoNome: ["Nome da pessoa", "Nome", "Contato"],
  telefone: ["Telefone principal (WhatsApp)", "Telefone", "WhatsApp"],
  telefone2: ["Telefone 2"],
  tipo: ["Tipo"],
  matrizFilial: ["Matriz/Filial"],
  grupo: ["Grupo"],
  cidade: ["Cidade"],
  uf: ["UF"],
  cidadeUf: ["Cidade/UF"],
  vip: ["VIP"],
  equipamento: ["Equipamento"],
  segmento: ["Segmento"],
  situacao: ["Situação"],
  registro: ["Últ. registro CRM", "Último registro"],
  interesse: ["Interesse em equipamento"],
  observacoes: ["Observações"],
  ultimaCompra: ["Última Compra"],
  proximoContato: ["Próximo Contato"],
  arquivado: ["Arquivado"],
  dataCadastro: ["Data de Cadastro", "Data do cadastro", "Cadastro"],
} as const;

type Campo = keyof typeof COLUNAS;

export interface ResultadoCarteira {
  novos: number;
  atualizados: number;
  ignorados: number;
  /** Só no "Atualizar Planilha": quem entrou e quem foi pulado (e por quê). */
  adicionados: string[];
  pulados: { empresa: string; motivo: "já estava na carteira" | "estava arquivado" | "repetido no arquivo" }[];
}

export interface OpcoesImportacao {
  /** Atualizar Planilha: só acrescenta clientes novos; quem já existe não muda nada. */
  somenteNovos?: boolean;
}

const VAZIOS = new Set(["", "—", "-", "#N/A"]);

function simNao(v: string): boolean | null {
  const n = normalizar(v);
  if (n === "SIM" || n === "S") return true;
  if (n === "NAO" || n === "N") return false;
  return null;
}

function segmento(s: string): { segmento: string; segmentoOutro: string } {
  const conhecidos = ["COMUNICAÇÃO VISUAL", "SUBLIMAÇÃO", "DTG", "DTF", "UV", "OUTROS"];
  const achado = conhecidos.find((k) => normalizar(k) === normalizar(s));
  return achado ? { segmento: achado, segmentoOutro: "" } : { segmento: "OUTROS", segmentoOutro: s };
}

/** Datas: aceita data do Excel ou texto dd/mm/aaaa. Textos como "Hoje" ou "Atrasado (28/11)" são ignorados. */
function data(v: unknown): string | null {
  // Aceita também data com hora ("30/09/2026 08:47"): usa só a data.
  if (typeof v === "string") return lerDataDigitada(v.trim().split(/\s+/)[0] ?? "");
  return dataExcel(v);
}

/** "GOIANIA/GO" → cidade GOIANIA, UF GO. */
function separarCidadeUf(v: string): { cidade: string; uf: string } {
  const m = v.match(/^(.*)\/\s*([A-Za-z]{2})\s*$/);
  return m ? { cidade: m[1].trim(), uf: m[2].toUpperCase() } : { cidade: v.trim(), uf: "" };
}

/**
 * Exporta no formato exato da planilha inicial (carteira_inicial_GO_DF.xlsx, aba CLIENTES,
 * mesmas colunas e na mesma ordem), para ela editar no Excel e importar de volta.
 */
export function exportarCarteira(clientes: { c: Cliente; situacao: string }[], nomeArquivo = "carteira.xlsx") {
  const comoData = (iso: string | null | undefined) => {
    if (!iso) return "";
    const [a, m, d] = iso.split("-").map(Number);
    return new Date(a, m - 1, d);
  };
  exportarExcel(
    nomeArquivo,
    "CLIENTES",
    clientes.map(({ c, situacao }) => ({
      Empresa: c.empresa,
      "Razão social": c.razaoSocial,
      "CNPJ/CPF": c.cnpjCpf,
      "Nome da pessoa": c.contatoNome,
      // Só dígitos, como na planilha inicial.
      "Telefone principal (WhatsApp)": c.telefone,
      "Telefone 2": c.telefone2,
      Tipo: c.tipoDocumento,
      "Matriz/Filial": c.matrizFilial || (c.tipoDocumento === "CPF" ? "—" : ""),
      Grupo: c.grupo,
      Cidade: c.cidade,
      UF: c.uf,
      VIP: c.vip ? "SIM" : "NÃO",
      Equipamento: c.equipamento,
      Segmento: c.segmento === "OUTROS" && c.segmentoOutro ? c.segmentoOutro : c.segmento,
      Situação: situacao,
      "Últ. registro CRM": comoData(c.registroData),
      "Vence CRM em": comoData(c.registroData ? somarDias(c.registroData, VALIDADE_REGISTRO) : null),
      "Interesse em equipamento": c.interesseEquipamento ? "SIM" : "NÃO",
      Observações: c.observacoes,
      // Coluna extra no fim (a planilha inicial não tem): dá para editar e importar de volta.
      "Data de Cadastro": comoData(c.dataCadastro),
    })),
  );
}

export async function importarCarteira(arquivo: File, opcoes: OpcoesImportacao = {}): Promise<ResultadoCarteira> {
  const livro = await lerPlanilha(arquivo);
  // Usa a aba que tiver a coluna Empresa (de preferência "CLIENTES").
  const abas = [
    ...livro.SheetNames.filter((n) => normalizar(n) === "CLIENTES"),
    ...livro.SheetNames.filter((n) => normalizar(n) !== "CLIENTES"),
  ];
  const nomeAba = abas.find((n) => {
    const l = linhasDaAba(livro, n);
    return l.length > 0 && "Empresa" in l[0];
  });
  if (!nomeAba) {
    throw new Error('Não achei a lista de clientes. A planilha precisa de uma coluna chamada "Empresa".');
  }
  const linhas = linhasDaAba(livro, nomeAba);

  // Qual coluna da planilha corresponde a cada campo.
  const cabecalho = Object.keys(linhas[0]);
  const coluna = Object.fromEntries(
    (Object.keys(COLUNAS) as Campo[]).map((campo) => [
      campo,
      COLUNAS[campo].map((nome) => cabecalho.find((h) => normalizar(h) === normalizar(nome))).find(Boolean) ?? null,
    ]),
  ) as Record<Campo, string | null>;

  if (!coluna.telefone && !coluna.cnpjCpf) {
    throw new Error(
      `A aba "${nomeAba}" não parece ser a carteira: faltam as colunas de telefone ("Telefone principal (WhatsApp)" ou "Telefone") e "CNPJ/CPF".`,
    );
  }

  const ler = (l: Linha, campo: Campo): unknown => (coluna[campo] ? l[coluna[campo]!] : undefined);
  const lerTexto = (l: Linha, campo: Campo): string => {
    const t = texto(ler(l, campo));
    return VAZIOS.has(t) ? "" : t;
  };

  const existentes = await listarClientes();
  const porDocumento = new Map(existentes.filter((c) => c.cnpjCpf).map((c) => [somenteDigitos(c.cnpjCpf), c]));
  const porNome = new Map(existentes.map((c) => [normalizar(c.empresa), c]));

  const resultado: ResultadoCarteira = { novos: 0, atualizados: 0, ignorados: 0, adicionados: [], pulados: [] };
  /** Clientes criados nesta importação (para reconhecer linha repetida no próprio arquivo). */
  const criadosAgora = new Set<Cliente>();
  const dia = hoje();
  /** Clientes que vão ser gravados (novos sem id; existentes com id). */
  const gravar = new Set<Cliente>();

  for (const l of linhas) {
    const empresa = lerTexto(l, "empresa");
    if (!empresa) {
      resultado.ignorados++;
      continue;
    }

    // Só entram os campos que vieram preenchidos.
    const dados: Partial<Cliente> = { empresa };
    const textos: [Campo, keyof Cliente][] = [
      ["razaoSocial", "razaoSocial"],
      ["cnpjCpf", "cnpjCpf"],
      ["contatoNome", "contatoNome"],
      ["matrizFilial", "matrizFilial"],
      ["grupo", "grupo"],
      ["equipamento", "equipamento"],
      ["observacoes", "observacoes"],
    ];
    for (const [campo, chave] of textos) {
      const t = lerTexto(l, campo);
      if (t) (dados as Record<string, unknown>)[chave] = t;
    }
    const telefone = somenteDigitos(lerTexto(l, "telefone"));
    if (telefone) dados.telefone = telefone;
    const telefone2 = somenteDigitos(lerTexto(l, "telefone2"));
    if (telefone2) dados.telefone2 = telefone2;

    const cidadeUf = lerTexto(l, "cidadeUf");
    if (cidadeUf) Object.assign(dados, separarCidadeUf(cidadeUf));
    const cidade = lerTexto(l, "cidade");
    if (cidade) dados.cidade = cidade;
    const uf = lerTexto(l, "uf");
    if (uf) dados.uf = uf.toUpperCase();

    const doc = somenteDigitos(dados.cnpjCpf ?? "");
    const tipo = normalizar(lerTexto(l, "tipo"));
    if (tipo === "CNPJ" || tipo === "CPF") dados.tipoDocumento = tipo;
    else if (doc.length === 14) dados.tipoDocumento = "CNPJ";
    else if (doc.length === 11) dados.tipoDocumento = "CPF";
    if (!dados.matrizFilial && doc.length === 14) {
      dados.matrizFilial = doc.slice(8, 12) === "0001" ? "Matriz" : `Filial ${doc.slice(8, 12)}`;
    }

    const vip = simNao(lerTexto(l, "vip"));
    if (vip !== null) dados.vip = vip;
    const interesse = simNao(lerTexto(l, "interesse"));
    if (interesse !== null) dados.interesseEquipamento = interesse;
    const seg = lerTexto(l, "segmento");
    if (seg) Object.assign(dados, segmento(seg));
    const situacao = normalizar(lerTexto(l, "situacao"));
    if (situacao === "ATIVO" || situacao === "INATIVO" || situacao === "PROSPECT") dados.situacaoInicial = situacao;
    // Situação SUSPENSO na planilha suspende (e arquiva); outra situação tira a suspensão.
    const suspender = ["ATIVO", "INATIVO", "PROSPECT", "SUSPENSO"].includes(situacao) ? situacao === "SUSPENSO" : null;

    const registro = data(ler(l, "registro"));
    const ultimaCompra = data(ler(l, "ultimaCompra"));
    const proximo = data(ler(l, "proximoContato"));
    const cadastro = data(ler(l, "dataCadastro"));
    if (proximo) dados.proximoContato = proximo;
    const arquivar = simNao(lerTexto(l, "arquivado"));

    const existente = (doc && porDocumento.get(doc)) || porNome.get(normalizar(empresa));
    if (existente && opcoes.somenteNovos) {
      // Atualizar Planilha: quem já existe é pulado e não muda nada.
      resultado.pulados.push({
        empresa,
        motivo: criadosAgora.has(existente)
          ? "repetido no arquivo"
          : existente.arquivado
            ? "estava arquivado"
            : "já estava na carteira",
      });
      continue;
    }
    if (existente) {
      Object.assign(existente, dados);
      // O registro só anda para frente.
      if (registro && (!existente.registroData || registro > existente.registroData)) existente.registroData = registro;
      // Compra mais nova que a do sistema conta como compra (renova o registro, reativa...).
      if (ultimaCompra) Object.assign(existente, mudancasDaCompra(existente, ultimaCompra));
      if (cadastro) existente.dataCadastro = cadastro;
      if (arquivar !== null && Boolean(existente.arquivado) !== arquivar) {
        existente.arquivado = arquivar ? 1 : 0;
        existente.arquivadoEm = arquivar ? dia : null;
      }
      if (suspender !== null && Boolean(existente.suspenso) !== suspender) {
        existente.suspenso = suspender;
        existente.arquivado = suspender ? 1 : 0;
        existente.arquivadoEm = suspender ? dia : null;
      }
      if (!gravar.has(existente)) resultado.atualizados++;
      gravar.add(existente);
    } else {
      const novo: Cliente = {
        empresa,
        razaoSocial: "",
        cnpjCpf: "",
        tipoDocumento: "",
        matrizFilial: "",
        grupo: "",
        contatoNome: "",
        telefone: "",
        telefone2: "",
        cidade: "",
        uf: "",
        vip: false,
        equipamento: "",
        segmento: "",
        segmentoOutro: "",
        interesseEquipamento: false,
        observacoes: "",
        situacaoInicial: "",
        proximoContato: null,
        ...dados,
        suspenso: suspender === true,
        arquivado: arquivar || suspender ? 1 : 0,
        arquivadoEm: arquivar || suspender ? dia : null,
        // Sem Data de Cadastro na planilha, vale o dia da importação.
        dataCadastro: cadastro ?? dia,
        ultimaInteracao: null,
        ultimaCompra: ultimaCompra,
        // Sem data de registro na planilha, o registro começa no dia da importação.
        registroData: registro ?? dia,
        cicloDias: null,
      };
      if (doc) porDocumento.set(doc, novo);
      porNome.set(normalizar(empresa), novo);
      gravar.add(novo);
      criadosAgora.add(novo);
      resultado.adicionados.push(empresa);
      resultado.novos++;
    }
  }

  await gravarClientes([...gravar]);
  return resultado;
}
