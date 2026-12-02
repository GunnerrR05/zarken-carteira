import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import pacote from "./package.json" with { type: "json" };

// O app é publicado no GitHub Pages em /zarken-carteira/.
export default defineConfig({
  base: "/zarken-carteira/",
  define: { __VERSAO__: JSON.stringify(pacote.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "logo.png"],
      manifest: {
        name: "Zarken Carteira",
        short_name: "Zarken Carteira",
        description: "Gestão de carteira de clientes. Nenhum cliente esquecido.",
        lang: "pt-BR",
        display: "standalone",
        start_url: ".",
        background_color: "#E1E0DC",
        theme_color: "#4F6F8E",
        icons: [
          { src: "icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
});
