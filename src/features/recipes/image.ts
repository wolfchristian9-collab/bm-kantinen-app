/**
 * Fotos clientseitig verkleinern: Original max. 1600 px (JPEG 0,8) und Thumbnail max. 400 px.
 * Nutzt <img> + <canvas> (iOS 15 kompatibel). iOS wendet die EXIF-Ausrichtung beim
 * Dekodieren von <img> automatisch an (seit iOS 13.4), daher ist das Ergebnis korrekt gedreht.
 */

export const MAX_SIZE = 1600;
export const THUMB_SIZE = 400;
export const JPEG_QUALITY = 0.8;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Das Bild konnte nicht gelesen werden. Bitte ein JPEG-, PNG- oder HEIC-Foto wählen.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht erzeugt werden'))), 'image/jpeg', quality);
      return;
    }
    // Fallback über Data-URL
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bin = atob(dataUrl.split(',')[1] ?? '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    resolve(new Blob([bytes], { type: 'image/jpeg' }));
  });
}

export function targetSize(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

function render(img: HTMLImageElement, max: number, square: boolean): HTMLCanvasElement {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas nicht verfügbar');
  if (square) {
    // Thumbnail: mittig zugeschnitten (4:3), ideal für Raster und Listen
    const ratio = 4 / 3;
    let sw = iw;
    let sh = iw / ratio;
    if (sh > ih) {
      sh = ih;
      sw = ih * ratio;
    }
    const t = targetSize(sw, sh, max);
    canvas.width = t.w;
    canvas.height = t.h;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, t.w, t.h);
  } else {
    const t = targetSize(iw, ih, max);
    canvas.width = t.w;
    canvas.height = t.h;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, t.w, t.h);
  }
  return canvas;
}

export async function prepareFoto(file: Blob): Promise<{ blob: Blob; thumbnailBlob: Blob }> {
  const img = await loadImage(file);
  const full = render(img, MAX_SIZE, false);
  const blob = await canvasToBlob(full, JPEG_QUALITY);
  // Speicher früh freigeben (iOS hat enge Canvas-Limits)
  full.width = 0;
  full.height = 0;
  const thumb = render(img, THUMB_SIZE, true);
  const thumbnailBlob = await canvasToBlob(thumb, 0.75);
  thumb.width = 0;
  thumb.height = 0;
  return { blob, thumbnailBlob };
}
