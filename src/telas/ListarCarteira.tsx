import { useMemo, useState } from "react";
import { Janela } from "../componentes/Janela";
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
      lista.map((i) => ({
        "Próximo Contato": textoProximoContato(i).texto,
        Nome: i.c.contatoNome,
        Empresa: i.c.empresa,
        "Razão social": i.c.razaoSocial,
        "CNPJ/CPF": i.c.cnpjCpf,
        "Cidade/UF": cidadeUf(i.c),
        Situação: i.situacao,
        VIP: i.c.vip ? "SIM" : "NÃO",
        Equipamento: i.c.equipamento,
        Segmento: i.c.segmento === "OUTROS" && i.c.segmentoOutro ? i.c.segmentoOutro : i.c.segmento,
        "Última Compra": formatarData(i.ultimaCompra),
        Telefone: formatarTelefone(i.c.telefone),
        "Telefone 2": i.c.telefone2 ? formatarTelefone(i.c.telefone2) : "",
        Grupo: i.c.grupo,
        Arquivado: i.c.arquivado ? "SIM" : "NÃO",
      })),
    );
  }

  return (
    <Janela
      titulo="Carteira de Clientes"
      resumo={`${total.length} clientes · ${ativos} ativos · ${total.length - ativos} inativos · ${vip} VIP`}
      acoes={
        <>
          <button onClick={acoes.detalhes}>Ver Detalhes</button>
          <button onClick={acoes.contato}>Registrar Contato</button>
          <button onClick={acoes.whatsapp}>Abrir WhatsApp</button>
          <button onClick={acoes.copiarWhatsapp}>Copiar WhatsApp</button>
          <button onClick={acoes.compra}>Registrar Compra</button>
          <button onClick={acoes.editar}>Editar</button>
          <button onClick={acoes.arquivar}>{selecionado?.c.arquivado ? "Desarquivar" : "Arquivar"}</button>
          <button onClick={exportar}>Exportar Excel</button>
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
            <th>Nome</th>
            <th>Empresa</th>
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
            const destaque = i.situacao === "INATIVO" || prox.alerta;
            return (
              <tr
                key={i.id}
                className={`${destaque ? "linha-alerta" : ""} ${i.id === selecionadoId ? "selecionada" : ""} ${
                  i.c.arquivado ? "linha-arquivada" : ""
                }`}
                onClick={() => aoSelecionar(i.id)}
                onDoubleClick={() => aoAbrir(i.id)}
              >
                <td className={prox.alerta ? "txt-inativo" : ""}>{prox.texto}</td>
                <td className="txt-apagado">{i.c.contatoNome || "—"}</td>
                <td>{i.c.empresa}</td>
                <td>{i.c.cnpjCpf || "—"}</td>
                <td>{cidadeUf(i.c)}</td>
                <td className={i.situacao === "ATIVO" ? "txt-ativo" : "txt-inativo"}>
                  <b>{i.situacao}</b>
                </td>
                <td>{i.c.vip ? "SIM" : "NÃO"}</td>
                <td>{i.c.equipamento || "—"}</td>
                <td>{formatarData(i.ultimaCompra)}</td>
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
