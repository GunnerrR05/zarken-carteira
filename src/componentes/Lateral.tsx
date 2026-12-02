import { NavLink } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  CloudUpload,
  Droplets,
  FileSpreadsheet,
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
      { nome: "Backup", rota: "/backup", icone: CloudUpload },
      { nome: "Personalizar", rota: "/personalizar", icone: Palette },
      { nome: "Configurações", rota: "/configuracoes", icone: Settings },
    ],
  },
];

export function Lateral() {
  const { bloquear, frase, statusBackup } = useSessao();
  const carteira = useCarteira();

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
        <button onClick={bloquear} title="Atalho: Ctrl+L">
          <Lock size={16} aria-hidden /> Bloquear
        </button>
      </div>
    </nav>
  );
}
