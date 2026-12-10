/// <reference path="./node-builtins.d.ts" />
/**
 * Node-only entry (`@e3d/legal/templates`): reads the Markdown drafts of `templates/`.
 * Kept out of the main entry so that the estimator and the Pages Function never bundle file access.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { renderTemplateSource } from './render';

export const TEMPLATE_NAMES = [
  'cgv',
  'licence-utilisation',
  'clause-article-28',
  'fiche-de-remise',
  'politique-confidentialite-client',
  'mentions-legales-client',
  'information-retractation',
  'mentions-legales-editeur',
  'confidentialite-editeur',
  'registre-interet-legitime',
] as const;

export type TemplateName = (typeof TEMPLATE_NAMES)[number];

const DIRECTORY = new URL('../templates/', import.meta.url);

/** Names of the `.md` files actually present in `templates/`, without extension. */
export function listTemplateFiles(): string[] {
  return readdirSync(DIRECTORY)
    .filter((file) => file.endsWith('.md'))
    .map((file) => file.slice(0, -3))
    .sort();
}

/** Raw Markdown of a draft. Throws on an unknown name. */
export function readTemplate(name: TemplateName): string {
  if (!(TEMPLATE_NAMES as readonly string[]).includes(name)) throw new Error(`Unknown legal template "${name}".`);
  return readFileSync(new URL(`${name}.md`, DIRECTORY), 'utf8');
}

/**
 * Renders a draft: replaces `{{variables}}`, FAILS (`TemplateVariableError`) when one is missing,
 * and leaves the "BROUILLON" box and every `[À COMPLÉTER : …]` field visible.
 */
export function renderTemplate(name: TemplateName, variables: Readonly<Record<string, string>>): string {
  return renderTemplateSource(readTemplate(name), variables, name);
}
