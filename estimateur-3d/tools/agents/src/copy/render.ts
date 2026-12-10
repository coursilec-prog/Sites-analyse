/**
 * Turns a template written by the model into the email of one company: French typography first,
 * then the placeholders are replaced by plain values (company name, demo link). Nothing else from
 * the company, and nothing personal, is ever given to the model.
 */
import { NBSP, frenchTypography } from '@e3d/legal';
import { createHash } from 'node:crypto';

/** Adds the non-breaking spaces the model may have left out (before ; : ! ?, inside « »). */
export function fixTypography(text: string): string {
  return frenchTypography(
    text
      .replace(/"([^"\n]+)"/g, `«${NBSP}$1${NBSP}»`)
      .replace(/(?<=[\p{L}\p{N})\]'’»}])([;!?])/gu, `${NBSP}$1`)
      .replace(/(?<=[\p{L})\]»}])(:)(?=\s|$)/gmu, `${NBSP}$1`)
      .replace(/«(?=[^\s ])/g, `«${NBSP}`)
      .replace(/(?<=[^\s ])»/g, `${NBSP}»`),
  );
}

export interface RenderValues {
  entreprise: string;
  lienDemo: string;
}

function fill(text: string, values: RenderValues): string {
  return text.split('{{entreprise}}').join(values.entreprise).split('{{lien_demo}}').join(values.lienDemo);
}

export function renderEmail(template: { subject: string; body: string }, values: RenderValues): { subject: string; written: string } {
  const body = template.body.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { subject: fill(fixTypography(template.subject.trim()), values), written: fill(fixTypography(body), values) };
}

export function contentHash(subject: string, body: string): string {
  return createHash('sha256').update(`${subject}\n\n${body}`).digest('hex');
}
