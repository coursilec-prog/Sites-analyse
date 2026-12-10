/**
 * One document model, two renderers (plain text and HTML).
 * Templates only build data: every value reaches the HTML through `escapeHtml` in this file,
 * so a template cannot forget to escape a field typed by a visitor.
 */
import { escapeHtml, NBSP } from './format';

export interface EmailLink {
  /** Built by the Function from validated data (`tel:`, `https://wa.me/…`, `mailto:`, allowed origin). */
  href: string;
  label: string;
}

export interface EmailRow {
  label: string;
  value: string;
  link?: EmailLink;
}

export interface EmailSection {
  title: string;
  rows?: EmailRow[];
  bullets?: string[];
  paragraphs?: string[];
}

export interface EmailDocument {
  /** Short line above the headline (priority and score). */
  badge?: { text: string; tone: 'high' | 'normal' | 'low' };
  headline: string;
  intro: string[];
  actions: EmailLink[];
  sections: EmailSection[];
  footer: string[];
}

const TONES: Record<'high' | 'normal' | 'low', string> = {
  high: '#b91c1c',
  normal: '#1d4ed8',
  low: '#52525b',
};

function isEmpty(section: EmailSection): boolean {
  return !section.rows?.length && !section.bullets?.length && !section.paragraphs?.length;
}

/** « Champ : valeur », one field per line. */
export function renderText(document: EmailDocument): string {
  const lines: string[] = [];
  if (document.badge) lines.push(document.badge.text.toUpperCase());
  lines.push(document.headline, '');
  if (document.intro.length > 0) lines.push(...document.intro, '');
  if (document.actions.length > 0) {
    for (const action of document.actions) lines.push(`${action.label}${NBSP}: ${action.href}`);
    lines.push('');
  }
  for (const section of document.sections) {
    if (isEmpty(section)) continue;
    lines.push(section.title.toUpperCase());
    for (const row of section.rows ?? []) {
      lines.push(
        row.value.includes('\n')
          ? `${row.label}${NBSP}:\n${row.value.replace(/^/gm, '  ')}`
          : `${row.label}${NBSP}: ${row.value}`,
      );
    }
    for (const bullet of section.bullets ?? []) lines.push(`- ${bullet}`);
    for (const paragraph of section.paragraphs ?? []) lines.push(paragraph);
    lines.push('');
  }
  lines.push(...document.footer);
  return `${lines.join('\n').trimEnd()}\n`;
}

function text(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br>');
}

function anchor(link: EmailLink, style: string): string {
  return `<a href="${escapeHtml(link.href)}" style="${style}">${escapeHtml(link.label)}</a>`;
}

function renderSection(section: EmailSection): string {
  if (isEmpty(section)) return '';
  const parts: string[] = [
    `<h2 style="margin:24px 0 8px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#52525b">${escapeHtml(section.title)}</h2>`,
  ];
  if (section.rows?.length) {
    const rows = section.rows.map((row) => {
      const link = row.link ? `<br>${anchor(row.link, 'color:#1d4ed8')}` : '';
      return (
        '<tr>' +
        `<th align="left" valign="top" style="padding:6px 12px 6px 0;font-size:14px;font-weight:normal;color:#52525b;width:38%">${escapeHtml(row.label)}</th>` +
        `<td valign="top" style="padding:6px 0;font-size:15px;line-height:1.45;word-break:break-word">${text(row.value)}${link}</td>` +
        '</tr>'
      );
    });
    parts.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows.join('')}</table>`,
    );
  }
  if (section.bullets?.length) {
    const items = section.bullets.map((bullet) => `<li style="margin:0 0 4px">${text(bullet)}</li>`);
    parts.push(`<ul style="margin:0;padding:0 0 0 18px;font-size:15px;line-height:1.5">${items.join('')}</ul>`);
  }
  for (const paragraph of section.paragraphs ?? []) {
    parts.push(`<p style="margin:8px 0 0;font-size:15px;line-height:1.5">${text(paragraph)}</p>`);
  }
  return parts.join('');
}

export function renderHtml(document: EmailDocument, title: string): string {
  const badge = document.badge
    ? `<p style="margin:0 0 8px"><span style="display:inline-block;padding:4px 10px;border-radius:4px;background:${TONES[document.badge.tone]};color:#ffffff;font-size:13px;font-weight:bold">${escapeHtml(document.badge.text)}</span></p>`
    : '';
  const intro = document.intro
    .map((line) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.5">${text(line)}</p>`)
    .join('');
  const actions = document.actions.length
    ? `<p style="margin:16px 0 0">${document.actions
        .map((action) =>
          anchor(
            action,
            'display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border-radius:6px;background:#18181b;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none',
          ),
        )
        .join('')}</p>`
    : '';
  const footer = document.footer
    .map((line) => `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#52525b">${text(line)}</p>`)
    .join('');
  return (
    '<!doctype html>' +
    '<html lang="fr"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    `<title>${escapeHtml(title)}</title></head>` +
    '<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">' +
    '<div style="max-width:640px;margin:0 auto;padding:16px">' +
    '<div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:8px;padding:20px">' +
    badge +
    `<h1 style="margin:0 0 8px;font-size:20px;line-height:1.3">${escapeHtml(document.headline)}</h1>` +
    intro +
    actions +
    document.sections.map(renderSection).join('') +
    `<div style="margin-top:24px;padding-top:12px;border-top:1px solid #e4e4e7">${footer}</div>` +
    '</div></div></body></html>'
  );
}
