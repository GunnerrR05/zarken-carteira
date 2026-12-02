import { useEffect, useState, type FormEvent } from "react";
import {
  conferirCodigo,
  criarAcesso,
  entrar,
  precisaCodigo,
  senhaCriada,
  trocarSenha,
} from "../lib/seguranca";

type Etapa = "carregando" | "criar" | "entrar" | "codigo" | "novaSenha";

/** Tela de senha: primeira vez cria a senha e o código; depois de 3 erros pede o código. */
export function Acesso({ aoLiberar }: { aoLiberar: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>("carregando");
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    (async () => {
      if (!(await senhaCriada())) setEtapa("criar");
      else if (await precisaCodigo()) setEtapa("codigo");
      else setEtapa("entrar");
    })();
  }, []);

  const limpar = () => {
    setSenha("");
    setSenha2("");
    setCodigo("");
  };

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setErro("");
    setOcupado(true);
    try {
      if (etapa === "criar" || etapa === "novaSenha") {
        if (senha.length < 4) return setErro("A senha precisa ter pelo menos 4 caracteres.");
        if (senha !== senha2) return setErro("As duas senhas não são iguais.");
        if (etapa === "criar") {
          if (codigo.trim().length < 4) return setErro("O código de recuperação precisa ter pelo menos 4 caracteres.");
          await criarAcesso(senha, codigo);
        } else {
          await trocarSenha(senha);
        }
        limpar();
        aoLiberar();
      } else if (etapa === "entrar") {
        const r = await entrar(senha);
        setSenha("");
        if (r.ok) return aoLiberar();
        if (r.restantes === 0) {
          setEtapa("codigo");
          setErro("3 tentativas erradas. Digite o código de recuperação.");
        } else {
          setErro(`Senha incorreta. ${r.restantes === 1 ? "Resta 1 tentativa" : `Restam ${r.restantes} tentativas`}.`);
        }
      } else if (etapa === "codigo") {
        if (await conferirCodigo(codigo)) {
          limpar();
          setEtapa("novaSenha");
        } else {
          setCodigo("");
          setErro("Código de recuperação incorreto.");
        }
      }
    } finally {
      setOcupado(false);
    }
  }

  if (etapa === "carregando") return null;

  return (
    <div className="acesso">
      <form className="acesso-caixa" onSubmit={enviar}>
        <div className="marca">
          <img className="marca-logo" src={`${import.meta.env.BASE_URL}logo.png`} alt="" />
          <div>
            <div className="marca-nome">Zarken Carteira</div>
            <div className="marca-frase">Nenhum cliente esquecido.</div>
          </div>
        </div>

        {etapa === "criar" && (
          <>
            <p className="acesso-texto">
              Primeiro acesso. Crie a senha de entrada e o <b>código de recuperação</b> (usado se a senha for
              errada 3 vezes).
            </p>
            <label className="campo">
              <span>Senha</span>
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
            </label>
            <label className="campo">
              <span>Repita a senha</span>
              <input type="password" value={senha2} onChange={(e) => setSenha2(e.target.value)} />
            </label>
            <label className="campo">
              <span>Código de recuperação</span>
              <input type="password" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
            </label>
          </>
        )}

        {etapa === "entrar" && (
          <label className="campo">
            <span>Senha</span>
            <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
          </label>
        )}

        {etapa === "codigo" && (
          <>
            <p className="acesso-texto">O acesso foi travado depois de 3 senhas erradas.</p>
            <label className="campo">
              <span>Código de recuperação</span>
              <input type="password" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoFocus />
            </label>
          </>
        )}

        {etapa === "novaSenha" && (
          <>
            <p className="acesso-texto">Código correto. Crie uma nova senha.</p>
            <label className="campo">
              <span>Nova senha</span>
              <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus />
            </label>
            <label className="campo">
              <span>Repita a nova senha</span>
              <input type="password" value={senha2} onChange={(e) => setSenha2(e.target.value)} />
            </label>
          </>
        )}

        {erro && <div className="erro">{erro}</div>}

        <button className="primario largo" type="submit" disabled={ocupado}>
          {etapa === "entrar" ? "Entrar" : etapa === "codigo" ? "Confirmar código" : "Salvar e entrar"}
        </button>
      </form>
    </div>
  );
}
