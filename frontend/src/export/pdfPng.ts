import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import JSZip from 'jszip';
import { inlineImages, renderOffscreen, type ExportDeck } from './render';
import { safeFileName, saveBlob } from '../lib/api';

export async function exportPdf(deck: ExportDeck, onProgress?: (n: number, total: number) => void) {
  const override = await inlineImages(deck);
  const { els, cleanup } = await renderOffscreen(deck, override);
  try {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1280, 720], hotfixes: ['px_scaling'], compress: true });
    for (const [i, el] of els.entries()) {
      onProgress?.(i + 1, els.length);
      const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: null, logging: false, width: 1280, height: 720 });
      if (i > 0) pdf.addPage([1280, 720], 'landscape');
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 1280, 720, undefined, 'FAST');
    }
    pdf.setProperties({ title: deck.title, creator: 'PPTStudio' });
    const blob = pdf.output('blob');
    saveBlob(blob, `${safeFileName(deck.title)}.pdf`);
    return blob;
  } finally { cleanup(); }
}

const png = (el: HTMLElement) => toPng(el, { pixelRatio: 2, width: 1280, height: 720, cacheBust: true });

export async function exportPng(deck: ExportDeck, which: 'current' | 'all', current = 0, onProgress?: (n: number, total: number) => void) {
  const override = await inlineImages(deck);
  const only = which === 'current' ? [current] : undefined;
  const { els, cleanup } = await renderOffscreen(deck, override, only);
  try {
    const name = safeFileName(deck.title);
    if (which === 'current') {
      const url = await png(els[0]);
      const blob = await (await fetch(url)).blob();
      saveBlob(blob, `${name} - slide ${current + 1}.png`);
      return blob;
    }
    const zip = new JSZip();
    for (const [i, el] of els.entries()) {
      onProgress?.(i + 1, els.length);
      const url = await png(el);
      zip.file(`${name} - slide ${String(i + 1).padStart(2, '0')}.png`, url.split(',')[1], { base64: true });
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    saveBlob(blob, `${name}.zip`);
    return blob;
  } finally { cleanup(); }
}
