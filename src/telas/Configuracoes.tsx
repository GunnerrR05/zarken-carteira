import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { KeyRound, Lock, MessageCircle, ShieldCheck } from "lucide-react";
import { lerConfig, salvarConfig } from "../db/db";
import { Campo, Janela } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { conferirSenhaAtual, trocarCodigo, trocarSenha } from "../lib/seguranca";
import type { ModoWhatsApp } from "../lib/whatsapp";

const OPCOES_BLOQUEIO = [
  { valor: 0, nome: "Nunca (só quando eu clicar em Bloquear)" },
  { valor: 5, nome: "Depois de 5 minutos parado" },
  { valor: 10, nome: "Depois de 10 minutos parado" },
  { valor: 15, nome: "Depois de 15 minutos parado" },
  { valor: 30, nome: "Depois de 30 minutos parado" },
];

export function Configuracoes() {
  const { avisar } = useAvisos();
  const bloqueio = useLiveQuery(() => lerConfig("bloqueioAutomaticoMin", 0));
  const whatsapp = useLiveQuery(() => lerConfig<ModoWhatsApp>("whatsappModo", "aplicativo"));
  const [permanente, setPermanente] = useState<boolean | null>(null);
  const [uso, setUso] = useState("");

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPermanente).catch(() => setPermanente(null));
    navigator.storage
      ?.estimate?.()
      .then((e) => setUso(e.usage ? `${(e.usage / 1024 / 1024).toFixed(1)} MB usados` : ""))
      .catch(() => {});
  }, []);

  return (
    <Janela titulo="Configurações" largura="normal">
      <section className="grupo">
        <h2 className="titulo-secao">
          <Lock size={18} aria-hidden /> Bloqueio automático
        </h2>
        <select
          value={bloqueio ?? 0}
          onChange={async (e) => {
            await salvarConfig("bloqueioAutomaticoMin", Number(e.target.value));
            avisar("Bloqueio automático atualizado.");
          }}
          style={{ maxWidth: 380 }}
        >
          {OPCOES_BLOQUEIO.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.nome}
            </option>
          ))}
        </select>
        <p className="dica">O botão Bloquear (ou Ctrl+L) funciona sempre.</p>
      </section>

      <TrocarSenha />
      <TrocarCodigo />

      <section className="grupo">
        <h2 className="titulo-secao">
          <MessageCircle size={18} aria-hidden /> WhatsApp
        </h2>
        <div className="acoes">
          {(
            [
              ["aplicativo", "Abrir no aplicativo do WhatsApp (Windows)"],
              ["web", "Abrir no WhatsApp Web"],
            ] as [ModoWhatsApp, string][]
          ).map(([valor, nome]) => (
            <label key={valor} className="marcar">
              <input
                type="radio"
                name="whatsapp"
                checked={whatsapp === valor}
                onChange={async () => {
                  await salvarConfig("whatsappModo", valor);
                  avisar("Preferência do WhatsApp salva.");
                }}
              />
              {nome}
            </label>
          ))}
        </div>
      </section>

      <section className="grupo">
        <h2 className="titulo-secao">
          <ShieldCheck size={18} aria-hidden /> Dados deste computador
        </h2>
        <p>
          Os dados ficam só neste computador, dentro do Chrome, <b>criptografados</b> com a sua senha.{" "}
          {uso && <span className="dica">({uso})</span>}
        </p>
        <p>
          Proteção contra limpeza do Chrome:{" "}
          {permanente ? (
            <span className="pilula pilula-verde">Ativada</span>
          ) : (
            <span className="pilula pilula-laranja">Não confirmada</span>
          )}
        </p>
        {!permanente && (
          <p className="dica">
            Instale o app pelo Chrome (ícone de instalar na barra de endereço) para o Chrome proteger os dados. Mesmo
            assim, mantenha o backup na nuvem ligado.
          </p>
        )}
        <p className="dica">Versão {__VERSAO__}</p>
      </section>
    </Janela>
  );
}

function TrocarSenha() {
  const { avisar } = useAvisos();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");

  async function salvar() {
    if (!(await conferirSenhaAtual(atual))) return avisar("A senha atual está errada.", "erro");
    if (nova.length < 4) return avisar("A nova senha precisa ter pelo menos 4 caracteres.", "erro");
    if (nova !== repetir) return avisar("As duas senhas novas não são iguais.", "erro");
    await trocarSenha(nova);
    setAtual("");
    setNova("");
    setRepetir("");
    avisar("Senha trocada.");
  }

  return (
    <section className="grupo">
      <h2 className="titulo-secao">
        <KeyRound size={18} aria-hidden /> Trocar senha
      </h2>
      <div className="form-grade grade-3">
        <Campo rotulo="Senha atual">
          <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} />
        </Campo>
        <Campo rotulo="Nova senha">
          <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} />
        </Campo>
        <Campo rotulo="Repita a nova senha">
          <input type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
        </Campo>
      </div>
      <button className="primario" onClick={salvar} disabled={!atual || !nova} style={{ marginTop: 10 }}>
        Trocar senha
      </button>
    </section>
  );
}

function TrocarCodigo() {
  const { avisar } = useAvisos();
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");

  async function salvar() {
    if (!(await conferirSenhaAtual(senha))) return avisar("A senha está errada.", "erro");
    if (codigo.trim().length < 4) return avisar("O código precisa ter pelo menos 4 caracteres.", "erro");
    await trocarCodigo(codigo);
    setSenha("");
    setCodigo("");
    avisar("Código de recuperação trocado. Guarde o novo código num lugar seguro.");
  }

  return (
    <section className="grupo">
      <h2 className="titulo-secao">
        <KeyRound size={18} aria-hidden /> Trocar código de recuperação
      </h2>
      <div className="form-grade">
        <Campo rotulo="Senha atual">
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        </Campo>
        <Campo rotulo="Novo código de recuperação">
          <input type="password" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </Campo>
      </div>
      <button className="primario" onClick={salvar} disabled={!senha || !codigo} style={{ marginTop: 10 }}>
        Trocar código
      </button>
      <p className="dica">Se a senha for errada 3 vezes, o app pede este código.</p>
    </section>
  );
}

