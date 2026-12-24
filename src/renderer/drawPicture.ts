import { GRID } from '../core/picture/objects.ts';

/**
 * Draw a picture in the darkroom tone. Brightness is scaled to the still picture of the same
 * object, so every picture of it shares one brightness and movement is never brightened away.
 */
export function drawPicture(canvas: HTMLCanvasElement | null, data: Float32Array | null, scale: number): void {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  if (!data) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
  const img = ctx.createImageData(GRID, GRID);
  for (let i = 0; i < GRID * GRID; i++) {
    // Gentle curve so faint ghosts stay visible.
    const v = Math.min(1, Math.sqrt((data[i] ?? 0) / scale));
    img.data[4 * i] = 241 * v;
    img.data[4 * i + 1] = 232 * v;
    img.data[4 * i + 2] = 216 * v;
    img.data[4 * i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Save picture (spec feature 18): the picture with a "practice picture" label burned in, as PNG bytes.
 * The label always says it is a SIMULATED practice picture, never a medical image.
 */
export async function picturePng(data: Float32Array, scale: number, lines: string[]): Promise<Uint8Array> {
  const pic = document.createElement('canvas');
  pic.width = GRID; pic.height = GRID;
  drawPicture(pic, data, scale);
  const size = 768, pad = 32, foot = 28 * (lines.length + 1);
  const c = document.createElement('canvas');
  c.width = size + pad * 2; c.height = size + pad * 2 + foot;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15110E'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(pic, pad, pad, size, size);
  ctx.fillStyle = '#F0A83C'; ctx.fillRect(pad, pad + size + 12, size, 2);
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? '#F1E8D8' : '#B9AC99'; ctx.fillText(l, pad, pad + size + 44 + i * 28); });
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
