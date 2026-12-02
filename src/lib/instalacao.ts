import { useEffect, useState } from "react";

/**
 * Instalação do app pelo Chrome. O Chrome avisa ("beforeinstallprompt") quando o app
 * pode ser instalado; guardamos esse aviso para o botão "Instalar app" usar depois.
 * O aviso pode chegar antes do React montar, por isso a escuta começa já ao carregar.
 */

interface PedidoInstalacao extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pedido: PedidoInstalacao | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // o Chrome não mostra o aviso dele; usamos o nosso botão
  pedido = e as PedidoInstalacao;
  avisar();
});
window.addEventListener("appinstalled", () => {
  pedido = null;
  avisar();
});

/** Já está aberto como app instalado (janela própria)? */
export function abertoComoApp(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches;
}

export function useInstalacao() {
  const [, atualizar] = useState(0);
  useEffect(() => {
    const f = () => atualizar((n) => n + 1);
    ouvintes.add(f);
    return () => void ouvintes.delete(f);
  }, []);

  return {
    instalado: abertoComoApp(),
    podeInstalar: !!pedido,
    async instalar(): Promise<boolean> {
      if (!pedido) return false;
      await pedido.prompt();
      const { outcome } = await pedido.userChoice;
      pedido = null;
      avisar();
      return outcome === "accepted";
    },
  };
}
