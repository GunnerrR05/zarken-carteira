import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { adicionarCliente, atualizarCliente, listarClientes, obterCliente, SEGMENTOS, type Cliente } from "../db/db";
import { Campo, Grupo, Janela } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { hoje } from "../lib/datas";
import { normalizar, somenteDigitos } from "../lib/texto";

type Formulario = {
  empresa: string;
  razaoSocial: string;
  cnpjCpf: string;
  matrizFilial: string;
  grupo: string;
  contatoNome: string;
  telefone: string;
  telefone2: string;
  cidade: string;
  uf: string;
  vip: boolean;
  equipamento: string;
  segmento: string;
  segmentoOutro: string;
  interesseEquipamento: boolean;
  observacoes: string;
  proximoContato: string;
  /** prospect = ainda não comprou; cliente = ativo/inativo pelas compras; suspenso = CNPJ cancelado. */
  situacao: "prospect" | "cliente" | "suspenso";
};

const VAZIO: Formulario = {
  empresa: "",
  razaoSocial: "",
  cnpjCpf: "",
  matrizFilial: "",
  grupo: "",
  contatoNome: "",
  telefone: "",
  telefone2: "",
  cidade: "",
  uf: "GO",
  vip: false,
  equipamento: "",
  segmento: "",
  segmentoOutro: "",
  interesseEquipamento: false,
  observacoes: "",
  proximoContato: "",
  // Quem ela acabou de encontrar é um lead: começa como prospect.
  situacao: "prospect",
};

const UFS = ["GO", "DF", "AC", "AL", "AM", "AP", "BA", "CE", "ES", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"];

function tipoDocumento(doc: string): Cliente["tipoDocumento"] {
  const d = somenteDigitos(doc);
  if (d.length === 14) return "CNPJ";
  if (d.length === 11) return "CPF";
  return "";
}

/** Matriz = 0001 no CNPJ; 0002 em diante = filial. */
function matrizOuFilial(doc: string): string {
  const d = somenteDigitos(doc);
  if (d.length !== 14) return "";
  const n = d.slice(8, 12);
  return n === "0001" ? "Matriz" : `Filial ${n}`;
}

export function CadastrarCliente() {
  const { id } = useParams();
  const editando = id ? Number(id) : null;
  const navegar = useNavigate();
  const { avisar, confirmar } = useAvisos();
  const [f, setF] = useState<Formulario>(VAZIO);
  const [carregado, setCarregado] = useState(!editando);
  const [situacaoAntiga, setSituacaoAntiga] = useState<Cliente["situacaoInicial"]>("");
  const [jaComprou, setJaComprou] = useState(false);
  const [eraSuspenso, setEraSuspenso] = useState(false);

  useEffect(() => {
    if (!editando) return;
    obterCliente(editando).then((c) => {
      if (!c) return navegar("/carteira");
      setF({
        ...VAZIO,
        ...c,
        proximoContato: c.proximoContato ?? "",
        situacao: c.suspenso ? "suspenso" : c.situacaoInicial === "PROSPECT" && !c.ultimaCompra ? "prospect" : "cliente",
      });
      setSituacaoAntiga(c.situacaoInicial);
      setJaComprou(!!c.ultimaCompra);
      setEraSuspenso(!!c.suspenso);
      setCarregado(true);
    });
  }, [editando, navegar]);

  const mudar = <K extends keyof Formulario>(k: K, v: Formulario[K]) => setF((atual) => ({ ...atual, [k]: v }));

  async function salvar() {
    const empresa = f.empresa.trim().toUpperCase();
    if (!empresa) return avisar("Informe o nome da empresa.", "erro");
    const telefone = somenteDigitos(f.telefone);
    if (telefone && telefone.length < 10) return avisar("Telefone principal incompleto (coloque o DDD).", "erro");
    // Evita cliente duplicado.
    const todos = await listarClientes();
    const doc = somenteDigitos(f.cnpjCpf);
    const repetido = todos.find(
      (c) =>
        c.id !== editando &&
        ((doc && somenteDigitos(c.cnpjCpf) === doc) || normalizar(c.empresa) === normalizar(empresa)),
    );
    if (repetido) {
      const seguir = await confirmar(
        "Cliente parecido",
        <>
          Já existe <b>{repetido.empresa}</b> {repetido.cnpjCpf && <>({repetido.cnpjCpf})</>} na carteira
          {repetido.arquivado ? " (arquivado)" : ""}. Salvar mesmo assim?
        </>,
        "Salvar mesmo assim",
        "Voltar",
      );
      if (!seguir) return;
    }

    const dados = {
      empresa,
      razaoSocial: f.razaoSocial.trim().toUpperCase(),
      cnpjCpf: f.cnpjCpf.trim(),
      tipoDocumento: tipoDocumento(f.cnpjCpf),
      matrizFilial: f.matrizFilial.trim() || matrizOuFilial(f.cnpjCpf),
      grupo: f.grupo.trim().toUpperCase(),
      contatoNome: f.contatoNome.trim(),
      telefone,
      telefone2: somenteDigitos(f.telefone2),
      cidade: f.cidade.trim().toUpperCase(),
      uf: f.uf,
      vip: f.vip,
      equipamento: f.equipamento.trim(),
      segmento: f.segmento,
      segmentoOutro: f.segmento === "OUTROS" ? f.segmentoOutro.trim() : "",
      interesseEquipamento: f.interesseEquipamento,
      observacoes: f.observacoes.trim(),
      proximoContato: f.proximoContato || null,
      situacaoInicial: (f.situacao === "prospect"
        ? "PROSPECT"
        : situacaoAntiga === "ATIVO" || situacaoAntiga === "INATIVO"
          ? situacaoAntiga
          : "INATIVO") as Cliente["situacaoInicial"],
    };
    // Suspenso fica arquivado (só para consulta); tirar a suspensão traz de volta.
    const suspensao: Partial<Cliente> =
      f.situacao === "suspenso"
        ? eraSuspenso
          ? { suspenso: true }
          : { suspenso: true, arquivado: 1, arquivadoEm: hoje() }
        : eraSuspenso
          ? { suspenso: false, arquivado: 0, arquivadoEm: null }
          : { suspenso: false };

    if (editando) {
      await atualizarCliente(editando, { ...dados, ...suspensao });
      avisar("Cliente atualizado.");
      navegar(-1);
    } else {
      await adicionarCliente({
        ...dados,
        arquivado: 0,
        dataCadastro: hoje(),
        ultimaInteracao: null,
        ultimaCompra: null,
        suspenso: false,
        // O registro de 90 dias começa no dia do cadastro.
        registroData: hoje(),
        cicloDias: null,
      });
      avisar("Cliente cadastrado.");
      setF(VAZIO);
    }
  }

  if (!carregado) return null;

  return (
    <Janela
      titulo={editando ? "Editar Cliente" : "Cadastrar Cliente"}
      resumo="Campos com * são obrigatórios."
      largura="normal"
    >
      <Grupo titulo="Situação">
        <div className="escolha-situacao" role="radiogroup" aria-label="Situação do cliente">
          {(
            [
              ["prospect", "Prospect", "Ainda não comprou (lead). Vira Ativo sozinho na primeira compra."],
              ["cliente", "Cliente", "Já compra: Ativo ou Inativo pelas compras (90 dias)."],
              ...(editando
                ? [["suspenso", "Suspenso", "CNPJ cancelado / não trabalha mais com isso. Fica arquivado, só para consulta."]]
                : []),
            ] as [Formulario["situacao"], string, string][]
          ).map(([valor, nome, explica]) => (
            <label
              key={valor}
              className={`opcao-situacao ${f.situacao === valor ? "ativa" : ""} ${
                valor === "prospect" && jaComprou ? "desativada" : ""
              }`}
            >
              <input
                type="radio"
                name="situacao"
                checked={f.situacao === valor}
                disabled={valor === "prospect" && jaComprou}
                onChange={() => mudar("situacao", valor)}
              />
              <span>
                <b>{nome}</b>
                <small>{explica}</small>
              </span>
            </label>
          ))}
        </div>
        {jaComprou && <p className="dica">Este cliente já tem compra registrada, então não pode voltar a ser prospect.</p>}
      </Grupo>

      <Grupo titulo="Empresa">
        <div className="form-grade">
          <Campo rotulo="Empresa (nome curto, igual ao do relatório) *">
            <input value={f.empresa} onChange={(e) => mudar("empresa", e.target.value)} autoFocus />
          </Campo>
          <Campo rotulo="Razão social">
            <input value={f.razaoSocial} onChange={(e) => mudar("razaoSocial", e.target.value)} />
          </Campo>
          <Campo rotulo="CNPJ/CPF">
            <input value={f.cnpjCpf} onChange={(e) => mudar("cnpjCpf", e.target.value)} />
          </Campo>
          <Campo rotulo="Matriz/Filial">
            <input
              value={f.matrizFilial}
              placeholder={matrizOuFilial(f.cnpjCpf) || "automático pelo CNPJ"}
              onChange={(e) => mudar("matrizFilial", e.target.value)}
            />
          </Campo>
          <Campo rotulo="Grupo (empresas do mesmo dono)">
            <input value={f.grupo} onChange={(e) => mudar("grupo", e.target.value)} />
          </Campo>
          <Campo rotulo="Cidade">
            <input value={f.cidade} onChange={(e) => mudar("cidade", e.target.value)} />
          </Campo>
          <Campo rotulo="UF">
            <select value={f.uf} onChange={(e) => mudar("uf", e.target.value)}>
              {UFS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Segmento">
            <select value={f.segmento} onChange={(e) => mudar("segmento", e.target.value)}>
              <option value="">—</option>
              {SEGMENTOS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Campo>
          {f.segmento === "OUTROS" && (
            <Campo rotulo="Qual segmento? (opcional)">
              <input value={f.segmentoOutro} onChange={(e) => mudar("segmentoOutro", e.target.value)} />
            </Campo>
          )}
          <Campo rotulo="Equipamento">
            <input value={f.equipamento} onChange={(e) => mudar("equipamento", e.target.value)} />
          </Campo>
        </div>
        <div className="marcas">
          <label className="marcar">
            <input type="checkbox" checked={f.vip} onChange={(e) => mudar("vip", e.target.checked)} /> Cliente VIP
          </label>
          <label className="marcar">
            <input
              type="checkbox"
              checked={f.interesseEquipamento}
              onChange={(e) => mudar("interesseEquipamento", e.target.checked)}
            />{" "}
            Interesse em equipamento
          </label>
        </div>
      </Grupo>

      <Grupo titulo="Contato">
        <div className="form-grade">
          <Campo rotulo="Nome da pessoa de contato">
            <input value={f.contatoNome} onChange={(e) => mudar("contatoNome", e.target.value)} />
          </Campo>
          <Campo rotulo="Telefone principal (WhatsApp)">
            <input value={f.telefone} onChange={(e) => mudar("telefone", e.target.value)} placeholder="(62) 99999-9999" />
          </Campo>
          <Campo rotulo="Telefone 2">
            <input value={f.telefone2} onChange={(e) => mudar("telefone2", e.target.value)} />
          </Campo>
          <Campo rotulo="Próximo contato">
            <input type="date" value={f.proximoContato} onChange={(e) => mudar("proximoContato", e.target.value)} />
          </Campo>
          <Campo rotulo="Observações" largo>
            <textarea rows={3} value={f.observacoes} onChange={(e) => mudar("observacoes", e.target.value)} />
          </Campo>
        </div>
      </Grupo>

      {/* Botões embaixo, à direita: Cancelar e a ação principal. */}
      <div className="rodape-formulario">
        <button
          onClick={() => {
            if (editando) navegar(-1);
            else {
              setF(VAZIO);
              navegar("/carteira");
            }
          }}
        >
          Cancelar
        </button>
        <button className="primario" onClick={salvar}>
          {editando ? "Salvar alterações" : "Cadastrar cliente"}
        </button>
      </div>
    </Janela>
  );
}
