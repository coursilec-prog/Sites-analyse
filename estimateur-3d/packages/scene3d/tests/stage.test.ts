import { describe, expect, it } from 'vitest';
import { freeBand } from '../src/three/stage';

describe('band left free by the page overlays', () => {
  it('is the whole canvas without overlay', () => {
    expect(freeBand(260, 0, 0)).toEqual({ share: 1, shift: 0 });
    expect(freeBand(0, 50, 30)).toEqual({ share: 1, shift: 0 });
  });

  it('lies between the view buttons and the figures, the picture centred in it', () => {
    // A phone: buttons over the top 58 px, one row of figures over the bottom 34 px.
    const band = freeBand(260, 58, 34);
    expect(band.share).toBeCloseTo(168 / 260, 10);
    expect(band.shift).toBe(12);
    // Centre of the picture = middle of the band.
    expect(260 / 2 + band.shift).toBe(58 + (260 - 58 - 34) / 2);
    expect(freeBand(600, 0, 40).shift).toBe(-20);
  });

  it('never leaves less than half the height to the product', () => {
    const band = freeBand(200, 120, 80);
    expect(band.share).toBe(0.5);
    expect(band.shift).toBe(10);
  });

  it('grows past the canvas over a negative overlay, by half its height at most', () => {
    // Twenty pixels of garden run over the bottom: a closer look, the picture lower by half of them.
    expect(freeBand(200, 0, -20)).toEqual({ share: 1.1, shift: 10 });
    expect(freeBand(200, 30, -30)).toEqual({ share: 1, shift: 30 });
    expect(freeBand(200, -150, -150).share).toBe(1.5);
  });
});
