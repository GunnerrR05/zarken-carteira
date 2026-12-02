import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CopyPlus, Plus, Save, Trash2, Users } from "lucide-react";
import { listarClientes, listarEnvios } from "../db/db";
import { Campo, Janela, Modal } from "../componentes/Janela";
import { useAvisos } from "../componentes/Avisos";
import { formatarData } from "../lib/datas";
import { preencherMensagem } from "../lib/mensagens";
import {
  CAMPOS,
  PUBLICOS,
  TIPOS_CAMPANHA,
  lerModelos,
  mesAnterior,
  mesAtual,
  nomeDoMes,
  novoModeloLivre,
  salvarModelos,
  validadePadrao,
  type Campanha,
  type Modelo,
} from "../lib/modelos";
import { normalizar } from "../lib/texto";

const ehCampanha = (m: Modelo) => m.tipo === "campanha_mes" || m.tipo === "campanha_equip";

export function Mensagens() {
  const { avisar, confirmar } = useAvisos();
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [selId, setSelId] = useState("campanha_mes");
  const [versao, setVersao] = useState(0);
  const [mes] = useState(mesAtual());
  const [clientePrevia, setClientePrevia] = useState("");
  const [vendoEnvios, setVendoEnvios] = useState(false);
  const [alterado, setAlterado] = useState(false);
  const clientes = useLiveQuery(listarClientes);

  useEffect(() => {
    lerModelos().then(setModelos);
  }, []);

  const modelo = modelos?.find((m) => m.id === selId);
  const campanha: Campanha | undefined = modelo?.campanhas?.[mes];
  const campanhaDoMes = modelos?.find((m) => m.tipo === "campanha_mes")?.campanhas?.[mes];

  const clienteDaPrevia = useMemo(() => {
    const lista = clientes ?? [];
    return lista.find((c) => normalizar(c.empresa) === normalizar(clientePrevia)) ?? lista.find((c) => c.contatoNome) ?? lista[0];
  }, [clientes, clientePrevia]);

  function mudarModelo(m: Partial<Modelo>) {
    setModelos((lista) => lista!.map((x) => (x.id === selId ? { ...x, ...m } : x)));
    setAlterado(true);
  }

  function mudarCampanha(c: Partial<Campanha>) {
    if (!modelo) return;
    const atual: Campanha = campanha ?? {
      titulo: nomeDoMes(mes),
      validaAte: validadePadrao(mes),
      tipo: modelo.tipo === "campanha_equip" ? "Equipamento" : "Suprimentos",
      publico: modelo.tipo === "campanha_equip" ? "Interesse em equipamento" : "Todos",
      texto: "",
    };
    mudarModelo({ campanhas: { ...(modelo.campanhas ?? {}), [mes]: { ...atual, ...c } } });
  }

  function mudarVersao(texto: string) {
    if (!modelo) return;
    const versoes = [...modelo.versoes];
    versoes[versao] = texto;
    mudarModelo({ versoes });
  }

  async function salvar() {
    if (!modelos) return;
    await salvarModelos(modelos);
    setAlterado(false);
    avisar("Modelos salvos.");
  }

  function copiarMesAnterior() {
    const anterior = modelo?.campanhas?.[mesAnterior(mes)];
    if (!anterior) return avisar(`Não há campanha em ${nomeDoMes(mesAnterior(mes))} para copiar.`, "erro");
    mudarCampanha({ ...anterior, titulo: nomeDoMes(mes), validaAte: validadePadrao(mes) });
    avisar("Campanha do mês anterior copiada. Ajuste o texto e salve.");
  }

  async function excluirModelo() {
    if (!modelo || modelo.tipo !== "livre") return;
    if (!(await confirmar("Excluir modelo", <>Excluir o modelo <b>{modelo.nome}</b>?</>, "Excluir", "Cancelar"))) return;
    const lista = modelos!.filter((m) => m.id !== modelo.id);
    setModelos(lista);
    await salvarModelos(lista);
    setSelId(lista[0].id);
  }

  if (!modelos || !modelo) return null;

  const previa = clienteDaPrevia
    ? preencherMensagem(modelo.versoes[versao] ?? "", clienteDaPrevia, {
        ...(campanha?.texto || campanhaDoMes?.texto ? { campanha_do_mes: campanha?.texto || campanhaDoMes!.texto } : {}),
        ultimo_suprimento: "último item comprado",
      })
    : "";

  return (
    <Janela
      titulo="Modelos de Mensagem"
      resumo="O sistema escolhe o modelo pela situação do cliente"
      acoes={
        <>
          <button className="primario" onClick={salvar} disabled={!alterado}>
            <Save size={16} aria-hidden /> Salvar Modelo
          </button>
          {ehCampanha(modelo) && (
            <button onClick={copiarMesAnterior}>
              <CopyPlus size={16} aria-hidden /> Copiar Campanha do Mês Anterior
            </button>
          )}
          <button onClick={() => setVendoEnvios(true)}>
            <Users size={16} aria-hidden /> Ver Quem Já Recebeu
          </button>
          {modelo.tipo === "livre" && (
            <button onClick={excluirModelo}>
              <Trash2 size={16} aria-hidden /> Excluir modelo
            </button>
          )}
          {alterado && <span className="dica">Há mudanças não salvas.</span>}
        </>
      }
    >
      <div className="mensagens">
        <aside className="lista-modelos">
          <div className="secao-titulo">Modelos</div>
          {modelos.map((m) => (
            <button
              key={m.id}
              className={`item-modelo ${m.id === selId ? "ativo" : ""}`}
              onClick={() => {
                setSelId(m.id);
                setVersao(0);
              }}
            >
              <b>{m.nome}</b>
              <span>
                {ehCampanha(m) && m.campanhas?.[mes]
                  ? `${m.campanhas[mes].titulo} · vale até ${formatarData(m.campanhas[mes].validaAte).slice(0, 5)}`
                  : m.quando}
              </span>
            </button>
          ))}
          <button
            className="item-modelo novo"
            onClick={() => {
              const novo = novoModeloLivre();
              setModelos([...modelos, novo]);
              setSelId(novo.id);
              setVersao(0);
              setAlterado(true);
            }}
          >
            <Plus size={16} aria-hidden /> Novo modelo
          </button>

          <div className="campos-auto">
            <div className="secao-titulo">Campos que se preenchem sozinhos</div>
            {CAMPOS.map((c) => (
              <button
                key={c.campo}
                className="campo-auto"
                title="Clique para colocar no texto"
                onClick={() => mudarVersao(`${modelo.versoes[versao] ?? ""}${c.campo}`)}
              >
                <code>{c.campo}</code> <span>{c.explica}</span>
              </button>
            ))}
            <p className="dica">Dica: escreva como você fala no WhatsApp. Curto, sem textão.</p>
          </div>
        </aside>

        <section className="editor-modelo">
          {modelo.tipo === "livre" && (
            <div className="form-grade">
              <Campo rotulo="Nome do modelo">
                <input value={modelo.nome} onChange={(e) => mudarModelo({ nome: e.target.value })} />
              </Campo>
              <Campo rotulo="Quando usar">
                <input value={modelo.quando} onChange={(e) => mudarModelo({ quando: e.target.value })} />
              </Campo>
            </div>
          )}

          {ehCampanha(modelo) && (
            <div className="grupo">
              <div className="form-grade grade-campanha">
                <Campo rotulo="Campanha de">
                  <input
                    value={campanha?.titulo ?? nomeDoMes(mes)}
                    onChange={(e) => mudarCampanha({ titulo: e.target.value })}
                  />
                </Campo>
                <Campo rotulo="Válida até">
                  <input
                    type="date"
                    value={campanha?.validaAte ?? validadePadrao(mes)}
                    onChange={(e) => mudarCampanha({ validaAte: e.target.value })}
                  />
                </Campo>
                <Campo rotulo="Tipo">
                  <select value={campanha?.tipo ?? TIPOS_CAMPANHA[0]} onChange={(e) => mudarCampanha({ tipo: e.target.value })}>
                    {TIPOS_CAMPANHA.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Público">
                  <select
                    value={campanha?.publico ?? (modelo.tipo === "campanha_equip" ? "Interesse em equipamento" : "Todos")}
                    onChange={(e) => mudarCampanha({ publico: e.target.value })}
                  >
                    {PUBLICOS.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Texto da campanha (muda todo mês) — entra no lugar de {campanha_do_mes}" largo>
                  <input
                    value={campanha?.texto ?? ""}
                    placeholder="ex.: 10% de desconto na tinta da F6370"
                    onChange={(e) => mudarCampanha({ texto: e.target.value })}
                  />
                </Campo>
              </div>
            </div>
          )}

          <div className="versoes">
            <span>Versões:</span>
            {modelo.versoes.map((_, k) => (
              <button key={k} className={k === versao ? "primario" : ""} onClick={() => setVersao(k)}>
                {k + 1}
              </button>
            ))}
            <button
              onClick={() => {
                mudarModelo({ versoes: [...modelo.versoes, ""] });
                setVersao(modelo.versoes.length);
              }}
            >
              <Plus size={14} aria-hidden /> versão
            </button>
            {modelo.versoes.length > 1 && (
              <button
                onClick={() => {
                  mudarModelo({ versoes: modelo.versoes.filter((_, k) => k !== versao) });
                  setVersao(0);
                }}
              >
                <Trash2 size={14} aria-hidden /> remover esta
              </button>
            )}
            <span className="dica">o sistema alterna entre as versões, pra mensagem não sair sempre igual</span>
          </div>

          <Campo rotulo={`Modelo da mensagem (versão ${versao + 1})`} largo>
            <textarea rows={6} value={modelo.versoes[versao] ?? ""} onChange={(e) => mudarVersao(e.target.value)} />
          </Campo>

          <div className="previa">
            <div className="titulo-com-acoes">
              <h3>Prévia com um cliente</h3>
              <input
                list="clientes-previa"
                placeholder={clienteDaPrevia?.empresa ?? "Escolha um cliente"}
                value={clientePrevia}
                onChange={(e) => setClientePrevia(e.target.value)}
                style={{ maxWidth: 260 }}
              />
              <datalist id="clientes-previa">
                {(clientes ?? []).map((c) => (
                  <option key={c.id} value={c.empresa} />
                ))}
              </datalist>
            </div>
            <div className="balao">{previa || <span className="txt-apagado">Sem texto ainda.</span>}</div>
          </div>
        </section>
      </div>

      {vendoEnvios && <ModalEnvios modelo={modelo} aoFechar={() => setVendoEnvios(false)} />}
    </Janela>
  );
}

function ModalEnvios({ modelo, aoFechar }: { modelo: Modelo; aoFechar: () => void }) {
  const dados = useLiveQuery(async () => {
    const [envios, clientes] = await Promise.all([listarEnvios(modelo.id), listarClientes()]);
    return { envios, nomes: new Map(clientes.map((c) => [c.id!, c.empresa])) };
  }, [modelo.id]);
  return (
    <Modal
      titulo={`Quem já recebeu · ${modelo.nome}`}
      subtitulo="Mensagens copiadas por este modelo (mais recentes primeiro)."
      aoFechar={aoFechar}
      largura={640}
      rodape={
        <>
          <span />
          <button onClick={aoFechar}>Fechar</button>
        </>
      }
    >
      <div className="tabela-caixa tabela-modal">
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th>Cliente</th>
              <th>Versão</th>
            </tr>
          </thead>
          <tbody>
            {dados?.envios.map((e) => (
              <tr key={e.id}>
                <td>
                  {formatarData(e.data)} {e.hora}
                </td>
                <td>{dados.nomes.get(e.clienteId) ?? "—"}</td>
                <td>{e.versao}</td>
              </tr>
            ))}
            {dados?.envios.length === 0 && (
              <tr>
                <td colSpan={3} className="vazio">
                  Ninguém recebeu este modelo ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
