/**
 * Every text colour of the stylesheet on every background it is used on: WCAG AA (4.5:1).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteRoot } from '../tools/demos';

const css = readFileSync(join(siteRoot, 'src/styles.css'), 'utf8');

function variable(name: string): string {
  const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{3,6});`, 'i').exec(css)?.[1];
  if (!value) throw new Error(`--${name} absent de styles.css`);
  return value.length === 4 ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}` : value;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const WHITE = '#ffffff';

describe('colours of the site', () => {
  it('reach a 4.5:1 contrast for text, on the light backgrounds and on the buttons', () => {
    const pairs: [string, string, string][] = [];
    for (const text of ['ink', 'ink-2', 'primary', 'primary-dark', 'ok', 'error']) {
      for (const background of ['bg', 'bg-2', 'mark']) pairs.push([`--${text} sur --${background}`, variable(text), variable(background)]);
    }
    // The accent marks the « not included » list, on the white or grey sections only.
    for (const background of ['bg', 'bg-2']) pairs.push([`--accent sur --${background}`, variable('accent'), variable(background)]);
    for (const background of ['primary', 'primary-dark', 'ink']) pairs.push([`blanc sur --${background}`, WHITE, variable(background)]);
    for (const [name, text, background] of pairs) expect(contrast(text, background), name).toBeGreaterThanOrEqual(4.5);
  });
});
