import { useMemo, useState } from "react";
import { CalendarCheck, CalendarClock, CalendarX, ClipboardCheck, Pencil, Plus, RotateCw, Trash2 } from "lucide-react";
import { excluirCrm, salvarCrm, type RegistroCrm } from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { useCarteira } from "../lib/carteira";
import { AVISO_CRM_A_PARTIR, VALIDADE_CRM, textoFaltam, useCrms, vencimentoCrm, type InfoCrm } from "../lib/crm";
import { formatarData, hoje } from "../lib/datas";
import { normalizar } from "../lib/texto";
import { Numero } from "./PainelDoDia";

type Filtro = "todos" | "vencendo" | "vencido" | "ok";

const ESTADO: Record<InfoCrm["estado"], { nome: string; classe: string }> = {
  vencido: { nome: "CRM vencido", classe: "pilula-vermelha" },
  vencendo: { nome: "Vencendo", classe: "pilula-laranja" },
  ok: { nome: "Em dia", classe: "pilula-verde" },
};

export function RegistroCrmTela() {
  const crms = useCrms();
  const { avisar, confirmar } = useAvisos();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<RegistroCrm | null>(null);
  const [renovando, setRenovando] = useState<InfoCrm | null>(null);

  const visiveis = useMemo(
    () =>
      (crms ?? []).filter(
        (i) => (filtro === "todos" || i.estado === filtro) && (!busca.trim() || normalizar(i.nome).includes(normalizar(busca))),
      ),
    [crms, filtro, busca],
  );

  if (!crms) return null;
  const conta = (e: InfoCrm["estado"]) => crms.filter((i) => i.estado === e).length;

  async function excluir(i: InfoCrm) {
    if (await confirmar("Excluir registro CRM", <>Excluir o registro de <b>{i.nome}</b>? Isso não pode ser desfeito.</>, "Excluir", "Cancelar")) {
      await excluirCrm(i.id);
      avisar("Registro excluído.");
    }
  }

  return (
    <Janela
      titulo="Registro CRM"
      resumo={`O CRM vale ${VALIDADE_CRM} dias. A partir do dia ${AVISO_CRM_A_PARTIR} o app avisa todo dia para registrar de novo.`}
      acoes={
        <button className="primario" onClick={() => setEditando({ empresa: "", clienteId: null, data: hoje() })}>
          <Plus size={16} aria-hidden /> Novo Registro
        </button>
      }
    >
      <div className="indicadores">
        <Numero rotulo="Registros" valor={crms.length} icone={ClipboardCheck} />
        <Numero rotulo={`Vencendo (dia ${AVISO_CRM_A_PARTIR} ao ${VALIDADE_CRM})`} valor={conta("vencendo")} icone={CalendarClock} cor={conta("vencendo") ? "vermelho" : undefined} />
        <Numero rotulo="CRM vencido" valor={conta("vencido")} icone={CalendarX} cor={conta("vencido") ? "vermelho" : undefined} />
        <Numero rotulo="Em dia" valor={conta("ok")} icone={CalendarCheck} cor="verde" />
      </div>

      <div className="abas">
        {(
          [
            ["todos", "Todos", crms.length],
            ["vencendo", "Vencendo", conta("vencendo")],
            ["vencido", "Vencidos", conta("vencido")],
            ["ok", "Em dia", conta("ok")],
          ] as const
        ).map(([valor, nome, n]) => (
          <button key={valor} className={filtro === valor ? "ativa" : ""} onClick={() => setFiltro(valor)}>
            {nome} <span className="contador">{n}</span>
          </button>
        ))}
      </div>
      <div className="filtros-simples">
        <input placeholder="Filtrar por empresa" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      <div className="tabela-caixa">
        <table className="tabela">
          <thead>
            <tr>
              <th>Situação</th>
              <th>Empresa</th>
              <th>Registrado em</th>
              <th>Vence em</th>
              <th>Prazo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className={`pilula ${ESTADO[i.estado].classe}`}>{ESTADO[i.estado].nome}</span>
                </td>
                <td>
                  <b>{i.nome}</b>
                  {i.r.clienteId === null && <div className="dica">Fora da carteira</div>}
                </td>
                <td>{formatarData(i.r.data)}</td>
                <td>{formatarData(i.vence)}</td>
                <td className={i.estado === "ok" ? "" : "txt-inativo"}>
                  {textoFaltam(i)} <span className="dica">· dia {i.dia}</span>
                </td>
                <td>
                  <div className="acoes">
                    <button onClick={() => setRenovando(i)}>
                      <RotateCw size={15} aria-hidden /> Registrei de novo
                    </button>
                    <button onClick={() => setEditando(i.r)} aria-label="Editar" title="Editar">
                      <Pencil size={15} aria-hidden />
                    </button>
                    <button onClick={() => excluir(i)} aria-label="Excluir" title="Excluir">
                      <Trash2 size={15} aria-hidden />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {visiveis.length === 0 && (
              <tr>
                <td colSpan={6} className="vazio">
                  {crms.length === 0 ? "Nenhum registro ainda. Clique em Novo Registro." : "Nenhum registro neste filtro."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editando && <ModalCrm inicial={editando} existentes={crms} aoFechar={() => setEditando(null)} />}
      {renovando && <ModalRenovar info={renovando} aoFechar={() => setRenovando(null)} />}
    </Janela>
  );
}

/** Novo registro ou correção de um registro (empresa e data). */
function ModalCrm({ inicial, existentes, aoFechar }: { inicial: RegistroCrm; existentes: InfoCrm[]; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const carteira = useCarteira();
  const nomeInicial = existentes.find((x) => x.id === inicial.id)?.nome ?? inicial.empresa;
  const [empresa, setEmpresa] = useState(nomeInicial);
  const [data, setData] = useState(inicial.data);

  // A busca da carteira mostra só os inativos (o CRM é para eles).
  const inativos = useMemo(
    () => (carteira ?? []).filter((i) => i.situacao === "INATIVO").sort((a, b) => a.c.empresa.localeCompare(b.c.empresa)),
    [carteira],
  );

  async function salvar() {
    const nome = empresa.trim();
    if (!nome) return avisar("Escolha um cliente da carteira ou digite o nome da empresa.", "erro");
    if (!data) return avisar("Informe a data em que registrou o CRM.", "erro");
    if (data > hoje()) return avisar("A data do registro não pode ser no futuro.", "erro");
    // Liga ao cliente da carteira quando o nome bate.
    const cliente = (carteira ?? []).find((i) => normalizar(i.c.empresa) === normalizar(nome));
    const repetido = existentes.find(
      (x) => x.id !== inicial.id && (cliente ? x.r.clienteId === cliente.id : normalizar(x.nome) === normalizar(nome)),
    );
    if (repetido) {
      return avisar(`${repetido.nome} já tem registro. Use "Registrei de novo" na lista para atualizar a data.`, "erro");
    }
    await salvarCrm({ ...inicial, empresa: cliente?.c.empresa ?? nome, clienteId: cliente?.id ?? null, data });
    avisar(inicial.id ? "Registro atualizado." : `Registro salvo. Vence em ${formatarData(vencimentoCrm(data))}.`);
    aoFechar();
  }

  return (
    <Modal
      titulo={inicial.id ? "Editar registro CRM" : "Novo registro CRM"}
      aoFechar={aoFechar}
      largura={520}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Empresa *" largo>
          <input
            list="crm-inativos"
            value={empresa}
            onChange={(e) => setEmpresa(e.target.value)}
            autoFocus
            placeholder="Escolha um inativo da carteira ou digite o nome"
          />
          <datalist id="crm-inativos">
            {inativos.map((i) => (
              <option key={i.id} value={i.c.empresa} />
            ))}
          </datalist>
        </Campo>
        <Campo rotulo="Data do registro do CRM *">
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value)} />
        </Campo>
        <Campo rotulo="Vence em">
          <input value={data ? formatarData(vencimentoCrm(data)) : "—"} readOnly tabIndex={-1} />
        </Campo>
      </div>
      <p className="dica">A lista mostra os clientes inativos da carteira. Digitando, dá para usar uma empresa que não está na carteira.</p>
    </Modal>
  );
}

/** Registrou o CRM de novo: troca a data e a contagem dos 90 dias recomeça. */
function ModalRenovar({ info, aoFechar }: { info: InfoCrm; aoFechar: () => void }) {
  const { avisar } = useAvisos();
  const [data, setData] = useState(hoje());

  async function salvar() {
    if (!data) return avisar("Informe a data do novo registro.", "erro");
    if (data > hoje()) return avisar("A data do registro não pode ser no futuro.", "erro");
    if (data < info.r.data) return avisar("A nova data não pode ser antes do registro atual.", "erro");
    await salvarCrm({ ...info.r, data });
    avisar(`CRM de ${info.nome} renovado. Vence em ${formatarData(vencimentoCrm(data))}.`);
    aoFechar();
  }

  return (
    <Modal
      titulo="Registrei o CRM de novo"
      subtitulo={
        <>
          <b>{info.nome}</b> · registro atual de {formatarData(info.r.data)}, vence em {formatarData(info.vence)}
        </>
      }
      aoFechar={aoFechar}
      largura={460}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={salvar}>
              Salvar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Data do novo registro">
          <input type="date" value={data} max={hoje()} onChange={(e) => setData(e.target.value)} autoFocus />
        </Campo>
        <Campo rotulo="Novo vencimento">
          <input value={data ? formatarData(vencimentoCrm(data)) : "—"} readOnly tabIndex={-1} />
        </Campo>
      </div>
    </Modal>
  );
}
