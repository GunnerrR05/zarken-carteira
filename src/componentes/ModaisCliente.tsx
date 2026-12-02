import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { listarContatos, listarVendasCliente } from "../db/db";
import { Campo, Grupo, Modal } from "./Janela";
import { EtiquetaSituacao } from "./Etiquetas";
import { useAvisos } from "./Avisos";
import { cidadeUf, type ClienteInfo } from "../lib/carteira";
import { formatarData, hoje, somarDias } from "../lib/datas";
import { formatarMoeda, formatarTelefone, lerValor } from "../lib/texto";
import {
  CATEGORIAS_COMPRA,
  RESULTADOS_CONTATO,
  TIPOS_CONTATO,
  registrarCompraManual,
  registrarContato,
} from "../lib/acoes";
import { abrirWhatsApp } from "../lib/whatsapp";

function Situacao({ valor }: { valor: string }) {
  return <EtiquetaSituacao situacao={valor} />;
}

function Subtitulo({ i }: { i: ClienteInfo }) {
  const c = i.c;
  return (
    <>
      {c.razaoSocial && <>Razão social: {c.razaoSocial} · </>}
      {c.cnpjCpf && <>{c.tipoDocumento || "Doc."} {c.cnpjCpf} · </>}
      {cidadeUf(c)} · VIP: {c.vip ? "SIM" : "NÃO"} · Situação: {i.situacao}
    </>
  );
}

function Historico({ clienteId }: { clienteId: number }) {
  const contatos = useLiveQuery(
    () => listarContatos(clienteId),
    [clienteId],
  );
  return (
    <Grupo titulo="Observações e histórico">
      <div className="historico">
        {contatos?.length === 0 && <div className="dica">Nenhum contato registrado ainda.</div>}
        {contatos?.map((h) => (
          <div key={h.id} className="historico-item">
            <b>
              {formatarData(h.data)} {h.hora} · {h.tipo} · {h.resultado}
            </b>
            {h.observacao && <div>{h.observacao}</div>}
            {h.proximoContato && <div className="dica">Próximo contato: {formatarData(h.proximoContato)}</div>}
          </div>
        ))}
        <div className="dica">O histórico nunca é apagado.</div>
      </div>
    </Grupo>
  );
}

function DadosCliente({ i }: { i: ClienteInfo }) {
  const c = i.c;
  return (
    <Grupo titulo="Dados do cliente">
      <div className="dados-grade">
        <div>
          Telefone: <b>{formatarTelefone(c.telefone)}</b>
        </div>
        <div>
          Nome: <b>{c.contatoNome || "—"}</b>
        </div>
        <div>
          Última compra: <b>{formatarData(i.ultimaCompra)}</b>
        </div>
        <div>
          Ciclo de compra: <b>{c.cicloDias ? `${c.cicloDias} dias` : "—"}</b>
        </div>
        <div>
          Situação: <Situacao valor={i.situacao} />
        </div>
        <div>
          Equipamento: <b>{c.equipamento || "—"}</b>
        </div>
        <div>
          VIP: <b>{c.vip ? "SIM" : "NÃO"}</b>
        </div>
        <div>
          Registro vence: <b>{formatarData(i.venceRegistro)}</b>
        </div>
      </div>
    </Grupo>
  );
}

export interface ExtraModal {
  /** Texto extra no título (ex.: "Tentativa de reativação"). */
  rotulo?: string;
  /** Executado depois de salvar. */
  /** Executado depois de salvar (na compra, recebe a data da compra). */
  aoSalvar?: (dados?: { data: string }) => Promise<void>;
}

export function ModalRegistrarContato({ i, aoFechar, extra }: { i: ClienteInfo; aoFechar: () => void; extra?: ExtraModal }) {
  const { avisar } = useAvisos();
  const [tipo, setTipo] = useState(TIPOS_CONTATO[0]);
  const [resultado, setResultado] = useState(RESULTADOS_CONTATO[0]);
  const [observacao, setObservacao] = useState("");
  const [proximo, setProximo] = useState(somarDias(hoje(), 7));

  async function salvar() {
    if (!proximo) return avisar("O próximo contato é obrigatório.", "erro");
    if (proximo < hoje()) return avisar("O próximo contato não pode ser no passado.", "erro");
    await registrarContato(i.id, { tipo, resultado, observacao: observacao.trim(), proximoContato: proximo });
    await extra?.aoSalvar?.();
    avisar("Contato registrado.");
    aoFechar();
  }

  return (
    <Modal
      titulo={extra?.rotulo ? `${extra.rotulo} · ${i.c.empresa}` : i.c.empresa}
      subtitulo={<Subtitulo i={i} />}
      aoFechar={aoFechar}
      largura={560}
      rodape={
        <>
          <button onClick={() => abrirWhatsApp(i.c.telefone)} disabled={!i.c.telefone}>
            Abrir WhatsApp
          </button>
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar Contato
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <DadosCliente i={i} />
      <Grupo titulo="Novo contato">
        <div className="form-grade">
          <Campo rotulo="Tipo">
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_CONTATO.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Resultado">
            <select value={resultado} onChange={(e) => setResultado(e.target.value)}>
              {RESULTADOS_CONTATO.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Observação" largo>
            <textarea rows={3} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
          </Campo>
          <Campo rotulo="Próximo Contato (obrigatório)">
            <input type="date" value={proximo} min={hoje()} onChange={(e) => setProximo(e.target.value)} />
          </Campo>
        </div>
      </Grupo>
      <Historico clienteId={i.id} />
    </Modal>
  );
}

export function ModalDetalhes({ i, aoFechar }: { i: ClienteInfo; aoFechar: () => void }) {
  const c = i.c;
  const compras = useLiveQuery(
    () => listarVendasCliente(i.id),
    [i.id],
  );
  const linhas: [string, string][] = [
    ["Empresa", c.empresa],
    ["Razão social", c.razaoSocial],
    ["CNPJ/CPF", c.cnpjCpf],
    ["Matriz/Filial", c.matrizFilial],
    ["Grupo", c.grupo],
    ["Pessoa de contato", c.contatoNome],
    ["Telefone (WhatsApp)", formatarTelefone(c.telefone)],
    ["Telefone 2", c.telefone2 ? formatarTelefone(c.telefone2) : ""],
    ["Cidade/UF", cidadeUf(c)],
    ["Segmento", c.segmento === "OUTROS" && c.segmentoOutro ? `OUTROS (${c.segmentoOutro})` : c.segmento],
    ["Equipamento", c.equipamento],
    ["Interesse em equipamento", c.interesseEquipamento ? "SIM" : "NÃO"],
    ["Próximo contato", formatarData(c.proximoContato)],
    ["Última interação", formatarData(c.ultimaInteracao)],
    ["Último registro", formatarData(c.registroData)],
    ["Cadastrado em", formatarData(c.dataCadastro)],
    ["Arquivado", c.arquivado ? "SIM" : "NÃO"],
    ["Observações", c.observacoes],
  ];
  return (
    <Modal
      titulo={c.empresa}
      subtitulo={<Subtitulo i={i} />}
      aoFechar={aoFechar}
      largura={640}
      rodape={
        <>
          <span />
          <button onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <DadosCliente i={i} />
      <Grupo titulo="Cadastro">
        <div className="dados-grade">
          {linhas.map(([k, v]) => (
            <div key={k}>
              {k}: <b>{v || "—"}</b>
            </div>
          ))}
        </div>
      </Grupo>
      <Grupo titulo="Compras">
        <div className="historico">
          {compras?.length === 0 && <div className="dica">Nenhuma compra registrada.</div>}
          {compras?.slice(0, 50).map((v) => (
            <div key={v.id}>
              {formatarData(v.data)} · {v.tipo} · {v.descricao} · <b>{formatarMoeda(v.total)}</b>
              {v.manual ? <span className="etiqueta">registrada à mão</span> : null}
            </div>
          ))}
        </div>
      </Grupo>
      <Historico clienteId={i.id} />
    </Modal>
  );
}

export function ModalRegistrarCompra({ i, aoFechar, extra }: { i: ClienteInfo; aoFechar: () => void; extra?: ExtraModal }) {
  const { avisar } = useAvisos();
  const [data, setData] = useState(hoje());
  const [valor, setValor] = useState("");
  const [tipo, setTipo] = useState(CATEGORIAS_COMPRA[0]);
  const [descricao, setDescricao] = useState("");

  async function salvar() {
    const total = lerValor(valor);
    if (!data) return avisar("Informe a data da compra.", "erro");
    if (data > hoje()) return avisar("A data da compra não pode ser no futuro.", "erro");
    if (total === null || total <= 0) return avisar("Informe o valor da compra.", "erro");
    await registrarCompraManual(i.c, { data, total, tipo, descricao: descricao.trim() });
    await extra?.aoSalvar?.({ data });
    avisar("Compra registrada. O cliente está ativo de novo.");
    aoFechar();
  }

  return (
    <Modal
      titulo={`Registrar Compra · ${i.c.empresa}`}
      subtitulo={<Subtitulo i={i} />}
      aoFechar={aoFechar}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar Compra
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Data da compra">
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value)} />
        </Campo>
        <Campo rotulo="Valor (R$)">
          <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" inputMode="decimal" />
        </Campo>
        <Campo rotulo="Categoria">
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {CATEGORIAS_COMPRA.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="O que comprou (opcional)">
          <input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </Campo>
      </div>
      <p className="dica">
        A compra conta na meta de forma provisória. Quando você importar o relatório de vendas que cobre essa data,
        ela sai da meta sozinha e passa a valer a do relatório (para não somar duas vezes).
      </p>
    </Modal>
  );
}
