import { publicAssetUrl } from './publicUrl';

/** Local pixel skins decorate data geometry; missing images keep the plain renderer usable. */
export const CHART_ART_PATHS = {
  upTop: 'candle-up-top.png', upMiddle: 'candle-up-middle.png', upBottom: 'candle-up-bottom.png', upWick: 'wick-up.png',
  downTop: 'candle-down-top.png', downMiddle: 'candle-down-middle.png', downBottom: 'candle-down-bottom.png', downWick: 'wick-down.png',
  priceUp: 'price-label-up-9slice.png', priceDown: 'price-label-down-9slice.png', priceNeutral: 'price-label-neutral-9slice.png',
  positionLong: 'position-label-long-9slice.png', positionShort: 'position-label-short-9slice.png', liquidation: 'position-label-liquidation-9slice.png',
} as const;
export type ChartArt = Partial<Record<keyof typeof CHART_ART_PATHS, HTMLImageElement>>;
export type CandleSkin = { top: HTMLImageElement; middle: HTMLImageElement; bottom: HTMLImageElement; wick: HTMLImageElement };
let loaded: ChartArt | undefined;
let pending: Promise<ChartArt> | undefined;
export const getChartArt = () => loaded;
export function loadChartArt(): Promise<ChartArt> {
  if (!pending) pending = Promise.all(Object.entries(CHART_ART_PATHS).map(([key, filename]) => new Promise<readonly [string, HTMLImageElement | undefined]>(resolve => {
    const image = new Image();
    image.onload = () => resolve([key, image]);
    image.onerror = () => resolve([key, undefined]);
    image.src = publicAssetUrl(`/assets/market/chart/${filename}`);
  }))).then(entries => { loaded = Object.fromEntries(entries); return loaded; });
  return pending;
}
export function candleSkin(art: ChartArt | undefined, up: boolean): CandleSkin | undefined {
  if (!art) return undefined;
  const prefix = up ? 'up' : 'down';
  const top = art[`${prefix}Top`], middle = art[`${prefix}Middle`], bottom = art[`${prefix}Bottom`], wick = art[`${prefix}Wick`];
  return top && middle && bottom && wick ? { top, middle, bottom, wick } : undefined;
}

/** Source slice order is left, top, right, bottom, as supplied in the pack. */
export function drawNineSlice(context: CanvasRenderingContext2D, image: HTMLImageElement, slices: readonly [number, number, number, number], x: number, y: number, width: number, height: number) {
  if (width <= 0 || height <= 0) return;
  const [left, top, right, bottom] = slices;
  const scaleX = Math.min(1, width / (left + right)), scaleY = Math.min(1, height / (top + bottom));
  const sourceX = [0, left, image.width - right], sourceY = [0, top, image.height - bottom];
  const sourceW = [left, image.width - left - right, right], sourceH = [top, image.height - top - bottom, bottom];
  const targetW = [left * scaleX, Math.max(0, width - (left + right) * scaleX), right * scaleX];
  const targetH = [top * scaleY, Math.max(0, height - (top + bottom) * scaleY), bottom * scaleY];
  const targetX = [x, x + targetW[0], x + width - targetW[2]], targetY = [y, y + targetH[0], y + height - targetH[2]];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    if (sourceW[col] > 0 && sourceH[row] > 0 && targetW[col] > 0 && targetH[row] > 0)
      context.drawImage(image, sourceX[col], sourceY[row], sourceW[col], sourceH[row], targetX[col], targetY[row], targetW[col], targetH[row]);
  }
}
export function drawSkinnedCandle(context: CanvasRenderingContext2D, skin: CandleSkin | undefined, x: number, y: number, width: number, height: number) {
  if (!skin || height < 5 || width < 4) { context.fillRect(x, y, width, height); return; }
  context.drawImage(skin.top, x, y, width, 2);
  context.drawImage(skin.middle, x, y + 2, width, height - 4);
  context.drawImage(skin.bottom, x, y + height - 2, width, 2);
}
