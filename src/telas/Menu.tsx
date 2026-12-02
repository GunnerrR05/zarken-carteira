import { useNavigate } from "react-router-dom";
import { useCarteira } from "../lib/carteira";
import { useSessao } from "../App";

const PRINCIPAIS: [string, string][] = [
  ["Painel do Dia", "/painel"],
  ["Dashboard", "/dashboard"],
  ["Cadastrar Cliente", "/cadastrar"],
  ["Buscar Cliente", "/buscar"],
  ["Listar Carteira", "/carteira"],
  ["Follow-ups", "/followups"],
  ["Reativação", "/reativacao"],
  ["Suprimentos", "/suprimentos"],
  ["Metas e Vendas", "/metas"],
  ["Mensagens", "/mensagens"],
  ["Agenda", "/agenda"],
];

export function Menu() {
  const navegar = useNavigate();
  const { bloquear, frase, statusBackup } = useSessao();
  const carteira = useCarteira();

  return (
    <div className="menu">
      <div className="marca">
        <div className="marca-icone">Z</div>
        <div>
          <div className="marca-nome">Zarken Carteira</div>
          <div className="marca-frase">{frase}</div>
        </div>
      </div>

      <nav className="menu-principal">
        {PRINCIPAIS.map(([nome, rota]) => (
          <button key={rota} onClick={() => navegar(rota)}>
            {nome}
          </button>
        ))}
      </nav>

      <hr />

      <div className="menu-secundario">
        <button onClick={() => navegar("/importar")}>Importar Planilha</button>
        <button onClick={() => navegar("/backup")}>Fazer Backup</button>
        <button onClick={() => navegar("/backup?restaurar=1")}>Restaurar Backup</button>
        <button onClick={() => navegar("/nuvem")}>Backup na nuvem</button>
        <button onClick={() => navegar("/configuracoes")}>Configurações</button>
        <button onClick={() => navegar("/personalizar")}>Personalizar</button>
        <button onClick={bloquear}>Bloquear</button>
        <button onClick={() => window.close()}>Sair</button>
      </div>

      <div className="menu-status">
        {statusBackup} · {carteira ? `${carteira.length} clientes na carteira` : "carregando…"}
      </div>
    </div>
  );
}
