import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  CloudUpload,
  Droplets,
  FilePlus2,
  FileSpreadsheet,
  MonitorDown,
  Lock,
  MessageSquareText,
  Palette,
  PhoneCall,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Target,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useSessao } from "../App";
import { useCarteira } from "../lib/carteira";
import { useInstalacao } from "../lib/instalacao";
import { useAvisos } from "./Avisos";
import { Modal } from "./Janela";

interface Item {
  nome: string;
  rota: string;
  icone: LucideIcon;
}

const SECOES: { titulo: string; itens: Item[] }[] = [
  {
    titulo: "Dia a dia",
    itens: [
      { nome: "Painel do Dia", rota: "/", icone: Sun },
      { nome: "Carteira", rota: "/carteira", icone: Users },
      { nome: "Registro CRM", rota: "/crm", icone: ClipboardCheck },
      { nome: "Buscar Cliente", rota: "/buscar", icone: Search },
      { nome: "Cadastrar Cliente", rota: "/cadastrar", icone: UserPlus },
      { nome: "Follow-ups", rota: "/followups", icone: PhoneCall },
      { nome: "Agenda", rota: "/agenda", icone: CalendarDays },
    ],
  },
  {
    titulo: "Vendas",
    itens: [
      { nome: "Reativação", rota: "/reativacao", icone: RotateCcw },
      { nome: "Suprimentos", rota: "/suprimentos", icone: Droplets },
      { nome: "Metas e Vendas", rota: "/metas", icone: Target },
      { nome: "Dashboard", rota: "/dashboard", icone: BarChart3 },
      { nome: "Mensagens", rota: "/mensagens", icone: MessageSquareText },
    ],
  },
  {
    titulo: "Ferramentas",
    itens: [
      { nome: "Importar Planilha", rota: "/importar", icone: FileSpreadsheet },
      { nome: "Atualizar Planilha", rota: "/atualizar", icone: FilePlus2 },
      { nome: "Backup", rota: "/backup", icone: CloudUpload },
      { nome: "Personalizar", rota: "/personalizar", icone: Palette },
      { nome: "Configurações", rota: "/configuracoes", icone: Settings },
    ],
  },
];

export function Lateral() {
  const { bloquear, frase, statusBackup } = useSessao();
  const carteira = useCarteira();
  const { instalado, podeInstalar, instalar } = useInstalacao();
  const { avisar } = useAvisos();
  const [ajuda, setAjuda] = useState(false);

  async function clicarInstalar() {
    if (!podeInstalar) return setAjuda(true);
    if (await instalar()) avisar("App instalado! Agora abra pelo ícone Zarken Carteira na área de trabalho.");
  }

  return (
    <nav className="lateral" aria-label="Menu">
      <div className="marca">
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
        <div>
          <strong>Zarken Carteira</strong>
          <span>{frase}</span>
        </div>
      </div>

      <div className="lateral-itens">
        {SECOES.map((s) => (
          <div key={s.titulo} className="secao-menu">
            <div className="secao-titulo">{s.titulo}</div>
            {s.itens.map(({ nome, rota, icone: Icone }) => (
              <NavLink key={rota} to={rota} end className={({ isActive }) => `item-menu${isActive ? " ativo" : ""}`}>
                <Icone size={18} strokeWidth={1.9} aria-hidden />
                {nome}
              </NavLink>
            ))}
          </div>
        ))}
      </div>

      <div className="rodape">
        <div className="status">
          <span>{carteira ? `${carteira.length} clientes na carteira` : "Carregando…"}</span>
          <span>{statusBackup}</span>
        </div>
        {!instalado && (
          <button className="primario" onClick={clicarInstalar}>
            <MonitorDown size={16} aria-hidden /> Instalar app
          </button>
        )}
        <button onClick={bloquear} title="Atalho: Ctrl+L">
          <Lock size={16} aria-hidden /> Bloquear
        </button>
      </div>
      {ajuda && <AjudaInstalar aoFechar={() => setAjuda(false)} />}
    </nav>
  );
}

/** Quando o Chrome não oferece a instalação direta (já instalado, janela anônima ou outro navegador). */
function AjudaInstalar({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Modal
      titulo="Como instalar o Zarken Carteira"
      aoFechar={aoFechar}
      largura={520}
      rodape={
        <>
          <span />
          <button className="primario" onClick={aoFechar}>
            Entendi
          </button>
        </>
      }
    >
      <ol className="passos">
        <li>
          Use o <b>Google Chrome normal</b>. Na <b>janela anônima</b> não dá para instalar, e os dados são apagados ao
          fechar.
        </li>
        <li>
          Na barra de endereço, à direita, clique no ícone de <b>monitor com seta</b> → <b>Instalar</b>.
        </li>
        <li>
          Se o ícone não aparecer: menu <b>⋮</b> → <b>Transmitir, salvar e compartilhar</b> →{" "}
          <b>Instalar Zarken Carteira…</b>
        </li>
        <li>
          Se ali aparecer <b>Abrir Zarken Carteira</b>, o app já está instalado: abra pelo ícone na área de trabalho.
        </li>
      </ol>
    </Modal>
  );
}
