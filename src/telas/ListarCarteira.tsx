import { useMemo, useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Copy, Eye, FileDown, MessageCircle, Pencil, PhoneCall, ShoppingCart, MessageSquareText, Trash2, Ban } from "lucide-react";
import { Janela } from "../componentes/Janela";
import { EtiquetaProximoContato, EtiquetaSituacao, EtiquetaVip } from "../componentes/Etiquetas";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { useOrdenacao } from "../componentes/Ordenacao";
import {
  cidadeUf,
  combinaBusca,
  ordemUrgencia,
  textoProximoContato,
  useCarteira,
  type ClienteInfo,
} from "../lib/carteira";
import { formatarData } from "../lib/datas";
import { exportarCarteira } from "../lib/importarCarteira";
import { suspenderCliente } from "../lib/acoes";
import { useAvisos } from "../componentes/Avisos";
import { formatarTelefone, normalizar, somenteDigitos } from "../lib/texto";

const FILTROS_VAZIOS = { busca: "", uf: "", situacao: "", equipamento: "", vip: "" };

export function ListarCarteira() {
  const [mostrarArquivados, setMostrarArquivados] = useState(false);
  const [f, setF] = useState(FILTROS_VAZIOS);
  // Suspensos ficam arquivados: ao filtrar por Suspenso, eles aparecem.
  const carteira = useCarteira(mostrarArquivados || f.situacao === "SUSPENSO");
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);
  const { avisar, confirmar } = useAvisos();

  const ufs = useMemo(() => [...new Set((carteira ?? []).map((i) => i.c.uf).filter(Boolean))].sort(), [carteira]);

  const lista = useMemo(() => {
    if (!carteira) return [];
    return carteira
      .filter((i) => combinaBusca(i, f.busca))
      .filter((i) => !f.uf || i.c.uf === f.uf)
      .filter((i) => !f.situacao || i.situacao === f.situacao)
      .filter((i) => !f.equipamento || normalizar(i.c.equipamento).includes(normalizar(f.equipamento)))
      .filter((i) => !f.vip || (f.vip === "SIM") === i.c.vip)
      .sort((a, b) => ordemUrgencia(a).localeCompare(ordemUrgencia(b)) || a.c.empresa.localeCompare(b.c.empresa));
  }, [carteira, f]);

  // Clicar no título da coluna ordena (crescente → decrescente → padrão por urgência).
  const { ordenar, titulo } = useOrdenacao<ClienteInfo, ColunaCarteira>(
    {
      proximo: (i) => i.c.proximoContato,
      cadastro: (i) => i.c.dataCadastro,
      empresa: (i) => i.c.empresa,
      contato: (i) => i.c.contatoNome,
      cnpj: (i) => somenteDigitos(i.c.cnpjCpf),
      cidade: (i) => cidadeUf(i.c).replace("—", ""),
      situacao: (i) => i.situacao,
      vip: (i) => (i.c.vip ? 0 : 1), // crescente = VIP primeiro
      equipamento: (i) => i.c.equipamento,
      ultimaCompra: (i) => i.ultimaCompra,
      telefone: (i) => i.c.telefone,
    },
    (i) => i.c.empresa,
  );
  const listaOrdenada = useMemo(() => ordenar(lista), [lista, ordenar]);

  const selecionado = lista.find((i) => i.id === selecionadoId);
  const { acoes, modais } = useAcoesCliente(selecionado);

  const total = carteira?.filter((i) => !i.c.arquivado) ?? [];
  const ativos = total.filter((i) => i.situacao === "ATIVO").length;
  const inativos = total.filter((i) => i.situacao === "INATIVO").length;
  const prospects = total.filter((i) => i.situacao === "PROSPECT").length;
  const vip = total.filter((i) => i.c.vip).length;

  async function suspender() {
    if (!selecionado) return;
    const c = selecionado.c;
    if (c.suspenso) {
      await suspenderCliente(c.id!, false);
      return avisar(`${c.empresa} não está mais suspenso e voltou para a carteira.`);
    }
    const ok = await confirmar(
      "Suspender cliente",
      <>
        Marcar <b>{c.empresa}</b> como <b>suspenso</b> (CNPJ cancelado / não trabalha mais com isso)? Ele é{" "}
        <b>arquivado</b>: some das listas, mas continua guardado para consulta (filtro Situação → Suspenso).
      </>,
      "Suspender",
      "Cancelar",
    );
    if (!ok) return;
    await suspenderCliente(c.id!, true);
    setSelecionadoId(null);
    avisar(`${c.empresa} foi suspenso e arquivado.`);
  }

  function exportar() {
    // Mesmo formato da planilha inicial: dá para editar no Excel e importar de volta.
    exportarCarteira(listaOrdenada.map((i) => ({ c: i.c, situacao: i.situacao })));
  }

  return (
    <Janela
      titulo="Carteira de Clientes"
      resumo={`${total.length} clientes · ${ativos} ativos · ${inativos} inativos · ${prospects} ${
        prospects === 1 ? "prospect" : "prospects"
      } · ${vip} VIP`}
      acoes={
        <>
          <button className="primario" onClick={acoes.contato} disabled={!selecionado}>
            <PhoneCall size={16} aria-hidden /> Registrar Contato
          </button>
          <button onClick={acoes.whatsapp} disabled={!selecionado}>
            <MessageCircle size={16} aria-hidden /> Abrir WhatsApp
          </button>
          <button onClick={acoes.mensagem} disabled={!selecionado}>
            <MessageSquareText size={16} aria-hidden /> Copiar Mensagem
          </button>
          <button onClick={acoes.copiarWhatsapp} disabled={!selecionado}>
            <Copy size={16} aria-hidden /> Copiar WhatsApp
          </button>
          <button onClick={acoes.detalhes} disabled={!selecionado}>
            <Eye size={16} aria-hidden /> Ver Detalhes
          </button>
          <button onClick={acoes.compra} disabled={!selecionado}>
            <ShoppingCart size={16} aria-hidden /> Registrar Compra
          </button>
          <button onClick={acoes.editar} disabled={!selecionado}>
            <Pencil size={16} aria-hidden /> Editar
          </button>
          <button onClick={acoes.arquivar} disabled={!selecionado}>
            {selecionado?.c.arquivado ? <ArchiveRestore size={16} aria-hidden /> : <Archive size={16} aria-hidden />}
            {selecionado?.c.arquivado ? "Desarquivar" : "Arquivar"}
          </button>
          <button onClick={suspender} disabled={!selecionado}>
            <Ban size={16} aria-hidden /> {selecionado?.c.suspenso ? "Tirar suspensão" : "Suspender"}
          </button>
          <button
            className="perigo"
            disabled={!selecionado}
            onClick={async () => {
              if (await acoes.excluir()) setSelecionadoId(null);
            }}
          >
            <Trash2 size={16} aria-hidden /> Excluir
          </button>
          <span className="espaco" />
          <button onClick={exportar}>
            <FileDown size={16} aria-hidden /> Exportar Excel
          </button>
          {!selecionado && <span className="dica dica-barra">Clique num cliente para ver as ações.</span>}
        </>
      }
    >
      <div className="filtros">
        <label className="campo campo-busca">
          <span>Buscar (nome, empresa, CNPJ ou telefone)</span>
          <input value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} autoFocus />
        </label>
        <label className="campo">
          <span>UF</span>
          <select value={f.uf} onChange={(e) => setF({ ...f, uf: e.target.value })}>
            <option value="">Todas</option>
            {ufs.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Situação</span>
          <select value={f.situacao} onChange={(e) => setF({ ...f, situacao: e.target.value })}>
            <option value="">Todas</option>
            <option value="ATIVO">Ativo</option>
            <option value="INATIVO">Inativo</option>
            <option value="PROSPECT">Prospect</option>
            <option value="SUSPENSO">Suspenso</option>
          </select>
        </label>
        <label className="campo">
          <span>Equipamento</span>
          <input value={f.equipamento} onChange={(e) => setF({ ...f, equipamento: e.target.value })} />
        </label>
        <label className="campo">
          <span>VIP</span>
          <select value={f.vip} onChange={(e) => setF({ ...f, vip: e.target.value })}>
            <option value="">Todos</option>
            <option>SIM</option>
            <option>NÃO</option>
          </select>
        </label>
        <button onClick={() => setF(FILTROS_VAZIOS)}>Limpar</button>
        <label className="marcar">
          <input type="checkbox" checked={mostrarArquivados} onChange={(e) => setMostrarArquivados(e.target.checked)} />
          Mostrar arquivados
        </label>
      </div>

      <TabelaCarteira
        lista={listaOrdenada}
        titulo={titulo}
        selecionadoId={selecionadoId}
        aoSelecionar={setSelecionadoId}
        aoAbrir={(id) => {
          setSelecionadoId(id);
          acoes.contato();
        }}
      />
      {modais}
    </Janela>
  );
}

type ColunaCarteira =
  | "proximo"
  | "cadastro"
  | "empresa"
  | "contato"
  | "cnpj"
  | "cidade"
  | "situacao"
  | "vip"
  | "equipamento"
  | "ultimaCompra"
  | "telefone";

function TabelaCarteira({
  lista,
  titulo,
  selecionadoId,
  aoSelecionar,
  aoAbrir,
}: {
  lista: ClienteInfo[];
  titulo: (coluna: ColunaCarteira, texto: string) => ReactNode;
  selecionadoId: number | null;
  aoSelecionar: (id: number) => void;
  aoAbrir: (id: number) => void;
}) {
  return (
    <div className="tabela-caixa">
      <table className="tabela">
        <thead>
          <tr>
            {titulo("proximo", "Próximo Contato")}
            {titulo("cadastro", "Data de Cadastro")}
            {titulo("empresa", "Empresa")}
            {titulo("contato", "Contato")}
            {titulo("cnpj", "CNPJ/CPF")}
            {titulo("cidade", "Cidade/UF")}
            {titulo("situacao", "Situação")}
            {titulo("vip", "VIP")}
            {titulo("equipamento", "Equipamento")}
            {titulo("ultimaCompra", "Última Compra")}
            {titulo("telefone", "Telefone")}
          </tr>
        </thead>
        <tbody>
          {lista.map((i) => {
            const prox = textoProximoContato(i);
            const destaque = prox.alerta;
            return (
              <tr
                key={i.id}
                className={`${destaque ? "linha-alerta" : ""} ${i.id === selecionadoId ? "selecionada" : ""} ${
                  i.c.arquivado ? "linha-arquivada" : ""
                }`}
                onClick={() => aoSelecionar(i.id)}
                onDoubleClick={() => aoAbrir(i.id)}
              >
                <td>
                  <EtiquetaProximoContato i={i} />
                </td>
                <td>{formatarData(i.c.dataCadastro)}</td>
                <td>
                  <b>{i.c.empresa}</b>
                </td>
                <td className={i.c.contatoNome ? "" : "txt-apagado"}>{i.c.contatoNome || "—"}</td>
                <td>{i.c.cnpjCpf || "—"}</td>
                <td>{cidadeUf(i.c)}</td>
                <td>
                  <EtiquetaSituacao situacao={i.situacao} />
                </td>
                <td>
                  <EtiquetaVip vip={i.c.vip} />
                </td>
                <td className={i.c.equipamento ? "" : "txt-apagado"}>{i.c.equipamento || "—"}</td>
                <td className={i.ultimaCompra ? "" : "txt-apagado"}>{formatarData(i.ultimaCompra)}</td>
                <td>{formatarTelefone(i.c.telefone)}</td>
              </tr>
            );
          })}
          {lista.length === 0 && (
            <tr>
              <td colSpan={11} className="vazio">
                Nenhum cliente encontrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
