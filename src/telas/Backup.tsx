import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudUpload, Download, FolderOpen, History, Link2, Upload } from "lucide-react";
import { lerConfig } from "../db/db";
import { Janela, Modal } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { useSessao } from "../App";
import {
  backupNaNuvem,
  baixarArquivo,
  escolherPastaNuvem,
  estadoNuvem,
  gerarBackup,
  lerArquivoBackup,
  listarBackupsNuvem,
  nomeDoBackup,
  nuvemSuportada,
  pastaNuvem,
  reconectarNuvem,
  restaurarBackup,
  resumoBackup,
} from "../lib/backup";
import { formatarData } from "../lib/datas";

type Backup = Awaited<ReturnType<typeof lerArquivoBackup>>;

function quando(texto: string) {
  return texto ? `${formatarData(texto.slice(0, 10))} às ${texto.slice(11, 16)}` : "nunca";
}

export function BackupTela() {
  const { avisar } = useAvisos();
  const { bloquear } = useSessao();
  const [ocupado, setOcupado] = useState(false);
  const [paraRestaurar, setParaRestaurar] = useState<Backup | null>(null);
  const [listaNuvem, setListaNuvem] = useState<string[] | null>(null);

  const nuvem = useLiveQuery(async () => {
    const [pasta, ultimo] = await Promise.all([pastaNuvem(), lerConfig<string>("ultimoBackupNuvem", "")]);
    return { pasta: pasta?.name ?? "", ultimo, estado: await estadoNuvem() };
  });

  const [recarregar, setRecarregar] = useState(0);
  useEffect(() => {
    if (nuvem?.estado !== "ok") return setListaNuvem(null);
    listarBackupsNuvem()
      .then((l) => setListaNuvem(l.map((b) => b.nome)))
      .catch(() => setListaNuvem(null));
  }, [nuvem?.estado, nuvem?.ultimo, recarregar]);

  async function tarefa(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // ela fechou a janela de escolher pasta
      avisar(e instanceof Error ? e.message : "Algo deu errado.", "erro");
    } finally {
      setOcupado(false);
    }
  }

  const escolherPasta = () =>
    tarefa(async () => {
      await escolherPastaNuvem();
      const nome = await backupNaNuvem();
      avisar(`Pasta conectada. Primeiro backup salvo: ${nome}`);
    });

  const reconectar = () =>
    tarefa(async () => {
      if (await reconectarNuvem()) {
        await backupNaNuvem();
        avisar("Pasta reconectada e backup feito.");
      } else avisar("A permissão não foi dada.", "erro");
    });

  const agoraNaNuvem = () =>
    tarefa(async () => {
      avisar(`Backup salvo na nuvem: ${await backupNaNuvem()}`);
      setRecarregar((n) => n + 1);
    });

  const baixar = () =>
    tarefa(async () => {
      baixarArquivo(await gerarBackup(), nomeDoBackup());
      avisar("Backup baixado (pasta Downloads).");
    });

  const abrirArquivo = (arquivo: File | undefined) =>
    arquivo && tarefa(async () => setParaRestaurar(await lerArquivoBackup(arquivo)));

  const abrirDaNuvem = (nome: string) =>
    tarefa(async () => {
      const item = (await listarBackupsNuvem()).find((b) => b.nome === nome);
      if (item) setParaRestaurar(await lerArquivoBackup(await item.arquivo()));
    });

  return (
    <Janela titulo="Backup" resumo="Os backups saem criptografados: só abrem com a senha ou o código de recuperação." largura="normal">
      <section className="grupo">
        <div className="titulo-com-acoes">
          <h2 className="titulo-secao">
            <CloudUpload size={18} aria-hidden /> Backup na nuvem (Google Drive)
          </h2>
          {nuvem?.estado === "ok" && <span className="pilula pilula-verde">Conectado</span>}
          {nuvem?.estado === "sem-permissao" && <span className="pilula pilula-laranja">Precisa reconectar</span>}
          {nuvem?.estado === "sem-pasta" && <span className="pilula pilula-cinza">Não configurado</span>}
        </div>

        {!nuvemSuportada() ? (
          <p className="erro">Este navegador não permite gravar numa pasta. Use o Google Chrome.</p>
        ) : nuvem?.estado === "sem-pasta" ? (
          <>
            <ol className="passos">
              <li>
                Instale o <b>Google Drive para computador</b> e entre com a conta Google. Ele cria a unidade{" "}
                <b>Google Drive (G:)</b> no Windows.
              </li>
              <li>
                Clique em <b>Escolher pasta</b>, abra <b>G: → Meu Drive</b>, crie uma pasta <b>Zarken Carteira</b> e
                selecione.
              </li>
              <li>
                Quando o Chrome perguntar, escolha <b>Permitir sempre</b> (assim o backup é automático).
              </li>
            </ol>
            <button className="primario" onClick={escolherPasta} disabled={ocupado}>
              <FolderOpen size={16} aria-hidden /> Escolher pasta
            </button>
          </>
        ) : (
          <>
            <p>
              Pasta: <b>{nuvem?.pasta}</b> · Último backup: <b>{quando(nuvem?.ultimo ?? "")}</b>
            </p>
            <p className="dica">
              Automático: uma vez por dia ao abrir o app e ao fechar/minimizar (se passou mais de 10 minutos do último).
              Ficam os 90 mais recentes.
            </p>
            <div className="acoes">
              {nuvem?.estado === "sem-permissao" ? (
                <button className="primario" onClick={reconectar} disabled={ocupado}>
                  <Link2 size={16} aria-hidden /> Reconectar pasta
                </button>
              ) : (
                <button className="primario" onClick={agoraNaNuvem} disabled={ocupado}>
                  <CloudUpload size={16} aria-hidden /> Fazer backup agora
                </button>
              )}
              <button onClick={escolherPasta} disabled={ocupado}>
                <FolderOpen size={16} aria-hidden /> Trocar pasta
              </button>
            </div>
          </>
        )}
      </section>

      <section className="grupo">
        <h2 className="titulo-secao">
          <Download size={18} aria-hidden /> Backup em arquivo
        </h2>
        <p className="dica">Baixa um arquivo .zkc na pasta Downloads (para guardar num pendrive, por exemplo).</p>
        <button onClick={baixar} disabled={ocupado}>
          <Download size={16} aria-hidden /> Baixar backup agora
        </button>
      </section>

      <section className="grupo">
        <h2 className="titulo-secao">
          <History size={18} aria-hidden /> Restaurar backup
        </h2>
        <p className="dica">
          Troca <b>todos</b> os dados atuais pelos do backup. Depois o app pede a senha que valia na época do backup.
        </p>
        <div className="acoes">
          <label className={`botao-arquivo ${ocupado ? "desativado" : ""}`}>
            <Upload size={16} aria-hidden /> Escolher arquivo de backup…
            <input
              type="file"
              accept=".zkc,application/json"
              onChange={(e) => {
                abrirArquivo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {listaNuvem && listaNuvem.length > 0 && (
            <select defaultValue="" onChange={(e) => e.target.value && abrirDaNuvem(e.target.value)} style={{ maxWidth: 360 }}>
              <option value="" disabled>
                Ou escolha um backup da nuvem ({listaNuvem.length})
              </option>
              {listaNuvem.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {paraRestaurar && (
        <ModalRestaurar
          backup={paraRestaurar}
          aoFechar={() => setParaRestaurar(null)}
          aoRestaurar={() =>
            tarefa(async () => {
              await restaurarBackup(paraRestaurar);
              setParaRestaurar(null);
              avisar("Backup restaurado. Entre com a senha do backup.");
              bloquear();
            })
          }
        />
      )}
    </Janela>
  );
}

function ModalRestaurar({ backup, aoFechar, aoRestaurar }: { backup: Backup; aoFechar: () => void; aoRestaurar: () => void }) {
  const r = resumoBackup(backup);
  const [confirmo, setConfirmo] = useState(false);
  return (
    <Modal
      titulo="Restaurar este backup?"
      subtitulo={`Backup de ${quando(r.criadoEm)}`}
      aoFechar={aoFechar}
      largura={500}
      rodape={
        <>
          <span />
          <div className="acoes">
            <button className="primario" onClick={aoRestaurar} disabled={!confirmo}>
              Restaurar
            </button>
            <button onClick={aoFechar}>Cancelar</button>
          </div>
        </>
      }
    >
      <div className="resultado">
        <div>
          <b>{r.clientes}</b> clientes · <b>{r.vendas.toLocaleString("pt-BR")}</b> linhas de vendas · <b>{r.contatos}</b> contatos
        </div>
      </div>
      <p>
        Os dados de agora serão <b>substituídos</b> por estes. Se quiser garantir, faça antes um backup dos dados atuais.
      </p>
      <label className="marcar">
        <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Entendi, pode trocar
        os dados
      </label>
    </Modal>
  );
}
