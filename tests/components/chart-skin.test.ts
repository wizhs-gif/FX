import { describe, expect, it } from 'vitest';
import { drawNineSlice, drawSkinnedCandle } from '../../src/assets/chartSkin';

const image = (width: number, height: number) => ({ width, height } as HTMLImageElement);
function recorder() {
  const images: unknown[][] = [], rectangles: number[][] = [];
  const context = { drawImage: (...args: unknown[]) => images.push(args), fillRect: (...args: number[]) => rectangles.push(args) } as unknown as CanvasRenderingContext2D;
  return { context, images, rectangles };
}
const skin = { top: image(8, 2), middle: image(8, 1), bottom: image(8, 2), wick: image(1, 1) };

describe('data-driven pixel chart skins', () => {
  it('keeps the label corners fixed and stretches only the interior', () => {
    const { context, images } = recorder();
    drawNineSlice(context, image(96, 32), [12, 8, 8, 8], 10, 20, 180, 24);
    expect(images).toHaveLength(9);
    expect(images[0].slice(1)).toEqual([0, 0, 12, 8, 10, 20, 12, 8]);
    expect(images[4].slice(1)).toEqual([12, 8, 76, 16, 22, 28, 160, 8]);
    expect(images[8].slice(1)).toEqual([88, 24, 8, 8, 182, 36, 8, 8]);
  });
  it('never draws negative or overflowing slices into a tiny label', () => {
    const { context, images } = recorder();
    drawNineSlice(context, image(96, 32), [12, 8, 8, 8], 0, 0, 9, 7);
    for (const args of images) {
      const [, , , , , x, y, width, height] = args as number[];
      expect(width).toBeGreaterThan(0); expect(height).toBeGreaterThan(0);
      expect(x + width).toBeLessThanOrEqual(9); expect(y + height).toBeLessThanOrEqual(7);
    }
  });
  it('fits three body pieces exactly inside the actual open/close rectangle', () => {
    const { context, images, rectangles } = recorder();
    drawSkinnedCandle(context, skin, 40, 60, 8, 17);
    expect(rectangles).toHaveLength(0);
    expect(images.map(args => args.slice(1))).toEqual([[40, 60, 8, 2], [40, 62, 8, 13], [40, 75, 8, 2]]);
  });
  it('uses a plain exact-size body for short or narrow candles instead of inflating them', () => {
    const { context, images, rectangles } = recorder();
    drawSkinnedCandle(context, skin, 10, 20, 8, 1);
    drawSkinnedCandle(context, skin, 30, 20, 2, 40);
    expect(images).toHaveLength(0);
    expect(rectangles).toEqual([[10, 20, 8, 1], [30, 20, 2, 40]]);
  });
});
