import type { jsPDF } from "jspdf";
import { agoraTexto, formatarData } from "./datas";

/**
 * Relatórios em PDF (baixados direto como arquivo). As bibliotecas só carregam
 * quando ela clica em "Exportar PDF".
 */

const AZUL: [number, number, number] = [79, 111, 142];
const ESCURO: [number, number, number] = [41, 43, 46];
const TEXTO: [number, number, number] = [21, 23, 25];
const CINZA: [number, number, number] = [85, 88, 92];
const BORDA: [number, number, number] = [207, 205, 199];
const MARGEM = 14;

export interface Pdf {
  doc: jsPDF;
  y: number;
  largura: number;
  altura: number;
  tabela: (opcoes: OpcoesTabela) => void;
}

export interface OpcoesTabela {
  cabecalho: string[];
  linhas: (string | number)[][];
  rodape?: (string | number)[];
  /** Colunas alinhadas à direita (números). */
  direita?: number[];
  larguras?: Record<number, number>;
}

async function carregarLogo(): Promise<string | null> {
  try {
    const resp = await fetch(`${import.meta.env.BASE_URL}logo.png`);
    const blob = await resp.blob();
    return await new Promise((ok) => {
      const leitor = new FileReader();
      leitor.onload = () => ok(String(leitor.result));
      leitor.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Começa o PDF com o cabeçalho (logo, título e subtítulo). */
export async function novoPdf(titulo: string, subtitulo: string, filtros?: string): Promise<Pdf> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();

  const logo = await carregarLogo();
  if (logo) doc.addImage(logo, "PNG", MARGEM, 10, 12, 12);
  const x = logo ? MARGEM + 15 : MARGEM;
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...TEXTO).text(titulo, x, 16);
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...AZUL).text(subtitulo, x, 21.5);
  doc.setFontSize(8).setTextColor(...CINZA).text(`Zarken Carteira · gerado em ${formatarData(agoraTexto().slice(0, 10))} às ${agoraTexto().slice(11)}`, largura - MARGEM, 16, { align: "right" });
  let y = 27;
  if (filtros) {
    doc.setFontSize(8.5).setTextColor(...CINZA);
    const linhas = doc.splitTextToSize(filtros, largura - 2 * MARGEM);
    doc.text(linhas, MARGEM, y);
    y += linhas.length * 4;
  }
  doc.setDrawColor(...BORDA).setLineWidth(0.3).line(MARGEM, y, largura - MARGEM, y);

  const pdf: Pdf = {
    doc,
    y: y + 5,
    largura,
    altura,
    tabela: (o) => {
      garantirEspaco(pdf, 20);
      autoTable(doc, {
        startY: pdf.y,
        head: [o.cabecalho],
        body: o.linhas,
        foot: o.rodape ? [o.rodape] : undefined,
        showFoot: "lastPage",
        margin: { left: MARGEM, right: MARGEM },
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 1.6, textColor: TEXTO, lineColor: BORDA, lineWidth: 0.1, overflow: "linebreak" },
        headStyles: { fillColor: ESCURO, textColor: [255, 255, 255], fontStyle: "bold" },
        footStyles: { fillColor: [240, 239, 235], textColor: TEXTO, fontStyle: "bold" },
        alternateRowStyles: { fillColor: [250, 249, 247] },
        columnStyles: Object.fromEntries([
          ...(o.direita ?? []).map((i) => [i, { halign: "right" as const }]),
          ...Object.entries(o.larguras ?? {}).map(([i, w]) => [Number(i), { cellWidth: w }]),
        ]),
        didParseCell: (d) => {
          if ((d.section === "head" || d.section === "foot") && o.direita?.includes(d.column.index)) d.cell.styles.halign = "right";
        },
      });
      pdf.y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    },
  };
  return pdf;
}

/** Pula de página se não couber. */
export function garantirEspaco(pdf: Pdf, precisa: number) {
  if (pdf.y + precisa > pdf.altura - 14) {
    pdf.doc.addPage();
    pdf.y = 16;
  }
}

export function secao(pdf: Pdf, titulo: string) {
  garantirEspaco(pdf, 16);
  pdf.doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...TEXTO).text(titulo, MARGEM, pdf.y);
  pdf.y += 4;
}

export function nota(pdf: Pdf, texto: string) {
  garantirEspaco(pdf, 8);
  pdf.doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...CINZA);
  const linhas = pdf.doc.splitTextToSize(texto, pdf.largura - 2 * MARGEM);
  pdf.doc.text(linhas, MARGEM, pdf.y);
  pdf.y += linhas.length * 3.6 + 2;
}

/** Linha de cartões (rótulo, valor grande e detalhe). */
export function cartoes(pdf: Pdf, itens: { rotulo: string; valor: string; detalhe?: string; cor?: [number, number, number] }[]) {
  garantirEspaco(pdf, 22);
  const gap = 3;
  const w = (pdf.largura - 2 * MARGEM - gap * (itens.length - 1)) / itens.length;
  itens.forEach((it, k) => {
    const x = MARGEM + k * (w + gap);
    pdf.doc.setDrawColor(...BORDA).setFillColor(255, 255, 255).roundedRect(x, pdf.y, w, 18, 2, 2, "FD");
    if (it.cor) pdf.doc.setFillColor(...it.cor).rect(x, pdf.y + 2, 1.2, 14, "F");
    pdf.doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...CINZA).text(it.rotulo, x + 3.5, pdf.y + 5);
    pdf.doc.setFont("helvetica", "bold").setFontSize(11.5).setTextColor(...(it.cor ?? TEXTO)).text(it.valor, x + 3.5, pdf.y + 11);
    if (it.detalhe) pdf.doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(...CINZA).text(it.detalhe, x + 3.5, pdf.y + 15.5);
  });
  pdf.y += 23;
}

export function barraProgresso(pdf: Pdf, fracao: number, legenda: string, cor: [number, number, number] = AZUL) {
  garantirEspaco(pdf, 14);
  const w = pdf.largura - 2 * MARGEM;
  pdf.doc.setFillColor(226, 224, 219).roundedRect(MARGEM, pdf.y, w, 4, 2, 2, "F");
  if (fracao > 0) pdf.doc.setFillColor(...cor).roundedRect(MARGEM, pdf.y, Math.max(4, w * Math.min(1, fracao)), 4, 2, 2, "F");
  pdf.doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...TEXTO).text(legenda, MARGEM, pdf.y + 9);
  pdf.y += 14;
}

/** Desenha um gráfico SVG da tela como imagem (com as cores já resolvidas). */
export async function imagemDoSvg(pdf: Pdf, svg: SVGSVGElement | null, larguraMm = pdf.largura - 2 * MARGEM) {
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const originais = svg.querySelectorAll("*");
  clone.querySelectorAll("*").forEach((el, k) => {
    const cs = getComputedStyle(originais[k]);
    for (const prop of ["fill", "stroke", "stroke-width", "opacity", "font-size", "font-family", "font-weight"]) {
      const v = cs.getPropertyValue(prop);
      if (v) (el as SVGElement).setAttribute(prop, v);
    }
  });
  const vb = svg.viewBox.baseVal;
  clone.setAttribute("width", String(vb.width));
  clone.setAttribute("height", String(vb.height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  try {
    const img = await new Promise<HTMLImageElement>((ok, erro) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = erro;
      i.src = url;
    });
    const escala = 2;
    const canvas = document.createElement("canvas");
    canvas.width = vb.width * escala;
    canvas.height = vb.height * escala;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const alturaMm = (larguraMm * vb.height) / vb.width;
    garantirEspaco(pdf, alturaMm + 4);
    // JPEG deixa o arquivo bem menor que PNG (o gráfico tem fundo branco).
    pdf.doc.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", MARGEM, pdf.y, larguraMm, alturaMm);
    pdf.y += alturaMm + 4;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Numera as páginas e baixa o arquivo. */
export function salvarPdf(pdf: Pdf, nomeArquivo: string) {
  const total = pdf.doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    pdf.doc.setPage(p);
    pdf.doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...CINZA);
    pdf.doc.text("Zarken Carteira · Nenhum cliente esquecido.", MARGEM, pdf.altura - 7);
    pdf.doc.text(`Página ${p} de ${total}`, pdf.largura - MARGEM, pdf.altura - 7, { align: "right" });
  }
  pdf.doc.save(nomeArquivo);
}

export const COR_VERDE: [number, number, number] = [31, 122, 61];
export const COR_VERMELHA: [number, number, number] = [180, 35, 24];
