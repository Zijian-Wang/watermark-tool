import { PDFDocument, degrees } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

const base = new URL('./', location.href);
GlobalWorkerOptions.workerSrc = new URL('pdf.worker.mjs', base).href;
export function loadPreview(bytes) {
  return getDocument({
    data: bytes.slice(), isEvalSupported: false, disableFontFace: false,
    cMapUrl: new URL('cmaps/', base).href, cMapPacked: true,
    standardFontDataUrl: new URL('standard_fonts/', base).href,
    wasmUrl: new URL('wasm/', base).href,
    iccUrl: new URL('iccs/', base).href,
  }).promise;
}
export async function renderPage(doc, n, max) {
  const page = await doc.getPage(n);
  const natural = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(3, max / Math.max(natural.width, natural.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport, background: '#ffffff' }).promise;
  return canvas;
}
export async function stampPdf(bytes, settings, draw, toBlob) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const overlays = new Map();
  const c = document.createElement('canvas');
  for (const page of doc.getPages()) {
    const { x, y, width: w, height: h } = page.getCropBox();
    const r = (page.getRotation().angle % 360 + 360) % 360;
    const [dw, dh] = r % 180 === 0 ? [w, h] : [h, w];
    if (dw <= 0 || dh <= 0) throw new Error('Invalid page size');
    const key = dw + ':' + dh;
    if (!overlays.has(key)) {
      const scale = Math.min(3, 1800 / Math.max(dw, dh));
      c.width = Math.max(1, Math.round(dw * scale));
      c.height = Math.max(1, Math.round(dh * scale));
      draw(c.getContext('2d'), c.width, c.height, settings);
      overlays.set(key, await doc.embedPng(await (await toBlob(c, 'image/png')).arrayBuffer()));
    }
    // PDF rotation is clockwise in the viewer; drawImage rotation is counterclockwise in
    // PDF user space. These are the bottom-left corners of the displayed CropBox.
    const [dx, dy] = ({0:[0,0],90:[w,0],180:[w,h],270:[0,h]})[r] || [0,0];
    page.drawImage(overlays.get(key),{ x:x+dx, y:y+dy, width:dw, height:dh, rotate:degrees(r) });
  }
  c.width = c.height = 1;
  return new Blob([await doc.save()],{type:'application/pdf'});
}
