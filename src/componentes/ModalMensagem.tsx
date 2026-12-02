import { useEffect, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { listarVendasCliente } from "../db/db";
import { Campo, Modal } from "./Janela";
import { useAvisos } from "./Avisos";
import type { ClienteInfo } from "../lib/carteira";
import {
  escolherModelo,
  lerModelos,
  proximaVersao,
  recebeuPosVenda,
  registrarMensagem,
  textoDoModelo,
  type Modelo,
} from "../lib/modelos";
import { calcularSuprimento } from "../lib/suprimentos";
import { abrirWhatsApp, copiarTexto } from "../lib/whatsapp";

/** Copia a mensagem certa para o cliente (o sistema escolhe o modelo; ela pode trocar). */
export function ModalMensagem({ i, aoFechar, modeloInicial }: { i: ClienteInfo; aoFechar: () => void; modeloInicial?: string }) {
  const { avisar } = useAvisos();
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [sugerido, setSugerido] = useState<string>("");
  const [modeloId, setModeloId] = useState<string>("");
  const [versao, setVersao] = useState(0);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    (async () => {
      const lista = await lerModelos();
      const vendas = await listarVendasCliente(i.id);
      const sup = calcularSuprimento(i, vendas) ?? undefined;
      const escolhido = escolherModelo(lista, i, sup, await recebeuPosVenda(i.c));
      setModelos(lista);
      setSugerido(escolhido.id);
      setModeloId(modeloInicial && lista.some((m) => m.id === modeloInicial) ? modeloInicial : escolhido.id);
    })();
  }, [i, modeloInicial]);

  const modelo = modelos.find((m) => m.id === modeloId);

  useEffect(() => {
    if (!modelo) return;
    (async () => {
      const v = await proximaVersao(modelo);
      setVersao(v);
      setTexto(await textoDoModelo(modelo, v, i.c, modelos));
    })();
  }, [modelo, i, modelos]);

  async function copiar(abrir: boolean) {
    if (!modelo || !texto.trim()) return avisar("A mensagem está vazia.", "erro");
    const ok = await copiarTexto(texto);
    if (!ok) return avisar("Não foi possível copiar.", "erro");
    await registrarMensagem(modelo, versao, i.c);
    avisar(abrir ? "Mensagem copiada. Cole no WhatsApp (Ctrl+V)." : "Mensagem copiada.");
    if (abrir) await abrirWhatsApp(i.c.telefone);
    aoFechar();
  }

  return (
    <Modal
      titulo={`Mensagem · ${i.c.empresa}`}
      subtitulo="O sistema escolhe o modelo pela situação do cliente. Você pode trocar e ajustar o texto."
      aoFechar={aoFechar}
      largura={600}
      rodape={
        <>
          <span className="dica">{modelo ? `Versão ${versao + 1} de ${modelo.versoes.length}` : ""}</span>
          <div className="acoes">
            <button className="primario" onClick={() => copiar(true)} disabled={!i.c.telefone}>
              <MessageCircle size={16} aria-hidden /> Copiar e abrir WhatsApp
            </button>
            <button onClick={() => copiar(false)}>
              <Copy size={16} aria-hidden /> Só copiar
            </button>
          </div>
        </>
      }
    >
      {!modelo ? (
        <p className="dica">Escolhendo o modelo…</p>
      ) : (
        <div className="form-grade">
          <Campo rotulo="Modelo" largo>
            <select value={modeloId} onChange={(e) => setModeloId(e.target.value)}>
              {modelos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                  {m.id === sugerido ? " (sugerido)" : ""}
                </option>
              ))}
            </select>
          </Campo>
          <Campo rotulo="Mensagem (pode ajustar antes de copiar)" largo>
            <textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </Campo>
          {texto.includes("{") && (
            <p className="erro campo-largo">
              Algum campo ficou sem valor (ex.: equipamento não cadastrado ou campanha do mês não preenchida). Ajuste o texto
              antes de copiar.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
