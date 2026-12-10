import { describe, expect, it } from 'vitest';
import { AA_LARGE, AA_TEXT, buildTheme, contrastRatio, ensureContrast, readableOn, relativeLuminance } from '../src/theme';

const BRANDS = [
  { primary: '#1F3A5F', accent: '#C2571A' },
  { primary: '#FFD400', accent: '#111111' },
  { primary: '#000000', accent: '#FFFFFF' },
  { primary: '#FFFFFF', accent: '#00A86B' },
  { primary: '#7A7A7A', accent: '#808080' },
  { primary: '#E4572E', accent: '#29335C' },
  { primary: '#2E8B57', accent: '#F2C14E', bg: '#101418', ink: '#F5F5F5' },
  { primary: '#9BD3F7', accent: '#F7B2AD', bg: '#FFFDF8', ink: '#777777' },
];

describe('theme', () => {
  it('computes luminance and contrast like WCAG', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(4.5);
  });

  it('picks black or white for the text of a button, whichever reads better', () => {
    expect(readableOn('#1f3a5f')).toBe('#ffffff');
    expect(readableOn('#ffd400')).toBe('#000000');
    for (let value = 0; value <= 255; value += 5) {
      const grey = `#${value.toString(16).padStart(2, '0').repeat(3)}`;
      expect(contrastRatio(readableOn(grey), grey), grey).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it('keeps every text and control colour readable, whatever the brand colours', () => {
    for (const colors of BRANDS) {
      const { vars } = buildTheme({ colors });
      const v = (name: string): string => vars[name] ?? '';
      const label = JSON.stringify(colors);
      for (const background of [v('--e3d-surface'), v('--e3d-page')]) {
        for (const text of ['--e3d-ink', '--e3d-ink-2', '--e3d-ink-3', '--e3d-primary-text', '--e3d-accent-text', '--e3d-danger', '--e3d-success', '--e3d-warning']) {
          expect(contrastRatio(v(text), background), `${label} ${text} on ${background}`).toBeGreaterThanOrEqual(AA_TEXT);
        }
        for (const edge of ['--e3d-line-strong', '--e3d-focus']) {
          expect(contrastRatio(v(edge), background), `${label} ${edge} on ${background}`).toBeGreaterThanOrEqual(AA_LARGE);
        }
      }
      expect(contrastRatio(v('--e3d-on-primary'), v('--e3d-primary')), `${label} button`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(v('--e3d-on-accent'), v('--e3d-accent')), `${label} accent`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(v('--e3d-primary-soft-ink'), v('--e3d-primary-soft')), `${label} soft`).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(v('--e3d-ink'), v('--e3d-primary-soft')), `${label} ink on soft`).toBeGreaterThanOrEqual(AA_TEXT);
      for (const status of ['danger', 'success', 'warning']) {
        expect(contrastRatio(v(`--e3d-${status}`), v(`--e3d-${status}-soft`)), `${label} ${status}`).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrastRatio(v('--e3d-ink'), v(`--e3d-${status}-soft`)), `${label} ink on ${status}`).toBeGreaterThanOrEqual(AA_TEXT);
      }
    }
  });

  it('follows the brand colour of the client', () => {
    const blue = buildTheme({ colors: { primary: '#1F3A5F', accent: '#C2571A' } }).vars;
    const green = buildTheme({ colors: { primary: '#0B6E4F', accent: '#C2571A' } }).vars;
    expect(blue['--e3d-primary']).toBe('#1f3a5f');
    expect(green['--e3d-primary']).toBe('#0b6e4f');
    expect(green['--e3d-primary-soft']).not.toBe(blue['--e3d-primary-soft']);
    expect(green['--e3d-surface']).toBe(blue['--e3d-surface']);
  });

  it('reports the colours it had to adjust, and leaves the readable ones alone', () => {
    expect(buildTheme({ colors: { primary: '#1F3A5F', accent: '#1F3A5F' } }).adjusted).toEqual([]);
    const pale = buildTheme({ colors: { primary: '#FFD400', accent: '#FFD400' } });
    expect(pale.adjusted.map((change) => change.token)).toContain('primary (texte)');
    expect(pale.vars['--e3d-primary']).toBe('#ffd400');
  });

  it('falls back to safe values on anything that is not a colour or a plain font name', () => {
    const { vars } = buildTheme({
      colors: { primary: 'red;}body{display:none', accent: 'url(https://tiers.example/x)', bg: '#fff', ink: 'javascript:alert(1)' },
      fonts: { ui: 'Inter"; } * { color: red', display: 'Georgia' },
    });
    for (const value of Object.values(vars)) expect(value).not.toMatch(/[;{}<>]|url\(|javascript:/i);
    expect(vars['--e3d-primary']).toMatch(/^#[0-9a-f]{6}$/);
    expect(vars['--e3d-font-display']).toMatch(/^"Georgia", system-ui/);
    expect(vars['--e3d-font-ui']).toMatch(/^system-ui/);
  });

  it('darkens or lightens a colour only as much as needed', () => {
    expect(ensureContrast('#1f3a5f', '#ffffff')).toBe('#1f3a5f');
    const fixed = ensureContrast('#ffd400', '#ffffff');
    expect(contrastRatio(fixed, '#ffffff')).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(fixed, '#ffffff')).toBeLessThan(AA_TEXT + 0.6);
  });
});
