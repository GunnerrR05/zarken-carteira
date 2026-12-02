import { useMemo, useState } from "react";
import { Janela } from "../componentes/Janela";
import { useAcoesCliente } from "../componentes/AcoesCliente";
import { cidadeUf, combinaBusca, textoProximoContato, useCarteira } from "../lib/carteira";
import { formatarData } from "../lib/datas";
import { formatarTelefone } from "../lib/texto";

/** Busca rápida (inclui arquivados), com as ações do cliente encontrado. */
export function BuscarCliente() {
  const carteira = useCarteira(true);
  const [busca, setBusca] = useState("");
  const [selecionadoId, setSelecionadoId] = useState<number | null>(null);

  const achados = useMemo(
    () => (busca.trim().length < 2 || !carteira ? [] : carteira.filter((i) => combinaBusca(i, busca)).slice(0, 50)),
    [carteira, busca],
  );
  const selecionado = achados.find((i) => i.id === selecionadoId) ?? (achados.length === 1 ? achados[0] : undefined);
  const { acoes, modais } = useAcoesCliente(selecionado);

  return (
    <Janela
      titulo="Buscar Cliente"
      largura="normal"
      acoes={
        <>
          <button onClick={acoes.detalhes}>Ver Detalhes</button>
          <button onClick={acoes.contato}>Registrar Contato</button>
          <button onClick={acoes.whatsapp}>Abrir WhatsApp</button>
          <button onClick={acoes.compra}>Registrar Compra</button>
          <button onClick={acoes.editar}>Editar</button>
          <button onClick={acoes.arquivar}>{selecionado?.c.arquivado ? "Desarquivar" : "Arquivar"}</button>
        </>
      }
    >
      <label className="campo campo-busca">
        <span>Digite nome, empresa, CNPJ/CPF ou telefone</span>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
      </label>

      <div className="lista-busca">
        {busca.trim().length >= 2 && achados.length === 0 && <div className="vazio">Nenhum cliente encontrado.</div>}
        {achados.map((i) => (
          <div
            key={i.id}
            className={`cartao-cliente ${i.id === selecionado?.id ? "selecionada" : ""}`}
            onClick={() => setSelecionadoId(i.id)}
            onDoubleClick={() => acoes.detalhes()}
          >
            <div className="cartao-titulo">
              <b>{i.c.empresa}</b>
              <span className={i.situacao === "ATIVO" ? "txt-ativo" : "txt-inativo"}>{i.situacao}</span>
              {i.c.vip && <span className="etiqueta">VIP</span>}
              {i.c.arquivado ? <span className="etiqueta">ARQUIVADO</span> : null}
            </div>
            <div className="dica">
              {i.c.razaoSocial} · {i.c.cnpjCpf || "sem documento"} · {cidadeUf(i.c)}
            </div>
            <div>
              {i.c.contatoNome || "—"} · {formatarTelefone(i.c.telefone)} · Última compra: {formatarData(i.ultimaCompra)}{" "}
              · Próximo contato: {textoProximoContato(i).texto}
            </div>
          </div>
        ))}
      </div>
      {modais}
    </Janela>
  );
}
