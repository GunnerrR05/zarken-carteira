import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAvisos } from "./Avisos";
import { ModalDetalhes, ModalRegistrarCompra, ModalRegistrarContato, type ExtraModal } from "./ModaisCliente";
import { ModalMensagem } from "./ModalMensagem";
import type { ClienteInfo } from "../lib/carteira";
import { arquivarCliente } from "../lib/acoes";
import { abrirWhatsApp, copiarTexto, numeroWhatsApp } from "../lib/whatsapp";

type ModalAberto = "detalhes" | "contato" | "compra" | "mensagem" | null;

/** Ações que aparecem em várias telas (carteira, painel, busca). */
export function useAcoesCliente(
  selecionado: ClienteInfo | undefined,
  extras?: { contato?: ExtraModal; compra?: ExtraModal; modeloMensagem?: string },
) {
  const { avisar, confirmar } = useAvisos();
  const navegar = useNavigate();
  const [modal, setModal] = useState<ModalAberto>(null);

  const exigir = (): ClienteInfo | null => {
    if (!selecionado) {
      avisar("Selecione um cliente na lista.", "erro");
      return null;
    }
    return selecionado;
  };

  const acoes = {
    detalhes: () => exigir() && setModal("detalhes"),
    contato: () => exigir() && setModal("contato"),
    compra: () => exigir() && setModal("compra"),
    mensagem: () => exigir() && setModal("mensagem"),
    editar: () => {
      const i = exigir();
      if (i) navegar(`/editar/${i.id}`);
    },
    whatsapp: async () => {
      const i = exigir();
      if (!i) return;
      if (!(await abrirWhatsApp(i.c.telefone))) avisar("Este cliente não tem telefone.", "erro");
    },
    copiarWhatsapp: async () => {
      const i = exigir();
      if (!i) return;
      const numero = numeroWhatsApp(i.c.telefone);
      if (!numero) return avisar("Este cliente não tem telefone.", "erro");
      avisar((await copiarTexto(`+${numero}`)) ? `Número copiado: +${numero}` : "Não foi possível copiar.");
    },
    arquivar: async () => {
      const i = exigir();
      if (!i) return;
      if (i.c.arquivado) {
        await arquivarCliente(i.id, false);
        return avisar(`${i.c.empresa} voltou para a carteira.`);
      }
      const ok = await confirmar(
        "Arquivar cliente",
        <>
          Arquivar <b>{i.c.empresa}</b>? Ele sai das listas, mas nada é apagado e ele pode voltar quando quiser
          (marque "Mostrar arquivados" na carteira).
        </>,
        "Arquivar",
        "Cancelar",
      );
      if (ok) {
        await arquivarCliente(i.id, true);
        avisar(`${i.c.empresa} foi arquivado.`);
      }
    },
  };

  const fechar = () => setModal(null);
  const modais =
    selecionado && modal ? (
      modal === "detalhes" ? (
        <ModalDetalhes i={selecionado} aoFechar={fechar} />
      ) : modal === "mensagem" ? (
        <ModalMensagem i={selecionado} aoFechar={fechar} modeloInicial={extras?.modeloMensagem} />
      ) : modal === "contato" ? (
        <ModalRegistrarContato i={selecionado} aoFechar={fechar} extra={extras?.contato} />
      ) : (
        <ModalRegistrarCompra i={selecionado} aoFechar={fechar} extra={extras?.compra} />
      )
    ) : null;

  return { acoes, modais };
}
