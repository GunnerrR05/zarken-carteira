import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, Copy, Eye, FileDown, MessageCircle, Pencil, PhoneCall, ShoppingCart, MessageSquareText } from "lucide-react";
import { Janela } from "../componentes/Janela";
import { EtiquetaProximoContato, EtiquetaSituacao, EtiquetaVip } from "../componentes/Etiquetas";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import {
  cidadeUf,
  combinaBusca,
  ordemUrgencia,
  textoProximoContato,
  useCarteira,
  type ClienteInfo,
} from "../lib/carteira";
import { formatarData } from "../lib/datas";
import { exportarExcel } from "../lib/excel";
import { formatarTelefone, normalizar } from "../lib/texto";

const FILTROS_VAZIOS = { busca: "", uf: "", situacao: "", equipamento: "", vip: "" };

export function ListarCarteira() {
  const [mostrarArquivados, setMostrarArquivados] = useState(false);
  const carteira = useCarteira(mostrarArquivados);
  const [f, setF] = useState(FILTROS_VAZIOS);
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);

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

  const selecionado = lista.find((i) => i.id === selecionadoId);
  const { acoes, modais } = useAcoesCliente(selecionado);

  const total = carteira?.filter((i) => !i.c.arquivado) ?? [];
  const ativos = total.filter((i) => i.situacao === "ATIVO").length;
  const vip = total.filter((i) => i.c.vip).length;

  function exportar() {
    exportarExcel(
      "carteira.xlsx",
      "Carteira",
      // Mesmos nomes de coluna que a importação entende: dá para editar no Excel e importar de volta.
      lista.map((i) => {
        const vazio = (d: string | null | undefined) => (d ? formatarData(d) : "");
        return {
          "Próximo Contato": vazio(i.c.proximoContato),
          Empresa: i.c.empresa,
          "Nome da pessoa": i.c.contatoNome,
          "Razão social": i.c.razaoSocial,
          "CNPJ/CPF": i.c.cnpjCpf,
          Cidade: i.c.cidade,
          UF: i.c.uf,
          Situação: i.situacao,
          VIP: i.c.vip ? "SIM" : "NÃO",
          Equipamento: i.c.equipamento,
          Segmento: i.c.segmento === "OUTROS" && i.c.segmentoOutro ? i.c.segmentoOutro : i.c.segmento,
          // A compra do próprio cliente (a do grupo aparece na tela, mas não vai para a planilha).
          "Última Compra": vazio(i.c.ultimaCompra),
          "Telefone principal (WhatsApp)": i.c.telefone ? formatarTelefone(i.c.telefone) : "",
          "Telefone 2": i.c.telefone2 ? formatarTelefone(i.c.telefone2) : "",
          Grupo: i.c.grupo,
          Tipo: i.c.tipoDocumento,
          "Matriz/Filial": i.c.matrizFilial,
          "Interesse em equipamento": i.c.interesseEquipamento ? "SIM" : "NÃO",
          "Últ. registro CRM": vazio(i.c.registroData),
          Observações: i.c.observacoes,
          Arquivado: i.c.arquivado ? "SIM" : "NÃO",
        };
      }),
    );
  }

  return (
    <Janela
      titulo="Carteira de Clientes"
      resumo={`${total.length} clientes · ${ativos} ativos · ${total.length - ativos} inativos · ${vip} VIP`}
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
            <option>ATIVO</option>
            <option>INATIVO</option>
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
        lista={lista}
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

function TabelaCarteira({
  lista,
  selecionadoId,
  aoSelecionar,
  aoAbrir,
}: {
  lista: ClienteInfo[];
  selecionadoId: number | null;
  aoSelecionar: (id: number) => void;
  aoAbrir: (id: number) => void;
}) {
  return (
    <div className="tabela-caixa">
      <table className="tabela">
        <thead>
          <tr>
            <th>Próximo Contato</th>
            <th>Empresa</th>
            <th>Contato</th>
            <th>CNPJ/CPF</th>
            <th>Cidade/UF</th>
            <th>Situação</th>
            <th>VIP</th>
            <th>Equipamento</th>
            <th>Última Compra</th>
            <th>Telefone</th>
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
              <td colSpan={10} className="vazio">
                Nenhum cliente encontrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
