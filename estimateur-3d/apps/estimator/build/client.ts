/**
 * Build-time loading of one client: reads `configs/clients/<id>/config.json` and its trade
 * template, validates both, and prepares what the page needs. Anything wrong stops the build.
 * Runs in Node only (loaded by the Vite config through the module runner).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { configAidsScheduleDate, resolveToday, validateClientConfig, validateTemplate } from '@e3d/core';
import type { ClientConfig, TradeTemplate } from '@e3d/core';
import { consentRequests, requiredMentions } from '@e3d/legal';
import { buildHeadersFile, createReference, ESTIMATOR_DATA_FORMAT, ESTIMATOR_DATA_PATH, validateSubmission } from '@e3d/lead';
import { buildTheme, GEOCODING_ORIGIN, KNOWN_RESULT_BLOCKS, scenePresetOf, ui, usesAddressSuggestions } from '@e3d/ui';

/** Site keys published by Cloudflare for tests: accepted only for demonstration clients. */
const TURNSTILE_TEST_KEYS = new Set([
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '1x00000000000000000000BB',
  '2x00000000000000000000BB',
  '3x00000000000000000000FF',
]);

const CLIENT_ID = /^[a-z0-9][a-z0-9-]{1,62}$/;

/** A logo or an option picture is a file of the client's `public/` folder, served by the page's own host. */
const LOGO_PATH = /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:svg|png|webp|avif|jpe?g)$/;

/** Names that the build or Pages own at the root of the output: a client file must not take them. */
const RESERVED_PUBLIC_NAMES = new Set(['index.html', '_headers', '_redirects', '_routes.json', '_worker.js', 'embed.js', 'assets', 'api', 'functions', 'robots.txt', ESTIMATOR_DATA_PATH.slice(1)]);

/**
 * `robots.txt` of every build: nothing is disallowed. Demonstrations stay out of search results through
 * `X-Robots-Tag: noindex` (see `_headers`), which a robot can only read on a page it is allowed to fetch.
 * Without this file, Pages would answer `/robots.txt` with the page of the estimator.
 */
export const ROBOTS_TXT = 'User-agent: *\nAllow: /\n';

/** Folder of the files a client ships as they are (logo): `configs/clients/<id>/public`, or null. */
export function clientPublicDir(clientId: string, repoRoot: string): string | null {
  const dir = resolve(repoRoot, 'configs/clients', clientId, 'public');
  return existsSync(dir) && statSync(dir).isDirectory() ? dir : null;
}

export interface ClientBuild {
  clientId: string;
  template: TradeTemplate;
  /** Client configuration without what only the server needs (recipients, webhook, sheet). */
  publicClient: ClientConfig;
  turnstileSiteKey: string;
  /** Content of the Pages `_headers` file. */
  headers: string;
  /** Content of `robots.txt`. */
  robots: string;
  /**
   * File the Function reads through `ASSETS` to recompute each lead: the public client and its template,
   * the same data as the page. Nothing in it that the page does not already ship.
   */
  estimatorData: { fileName: string; source: string };
  /** Values for `index.html`, not yet escaped. */
  page: { title: string; description: string; noScript: string; themeColor: string; themeCss: string };
  warnings: string[];
}

export class ClientBuildError extends Error {}

function readJson(path: string, what: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ClientBuildError(`${what} introuvable : ${path}`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new ClientBuildError(`${what} illisible (${path}) : ${error instanceof Error ? error.message : String(error)}`);
  }
}

function issuesText(issues: readonly { path: string; message: string }[]): string {
  return issues.map((issue) => `  - ${issue.path || '(racine)'} : ${issue.message}`).join('\n');
}

/** Removes what the browser must never receive. The price grid stays: the estimate is computed in the page. */
export function toPublicClient(client: ClientConfig): ClientConfig {
  const { webhook: _webhook, sheet: _sheet, ...leads } = client.leads;
  return { ...client, leads: { ...leads, recipients: [] } };
}

/**
 * `adapt` changes the configuration as read, before any check (prospect demonstrations, see
 * `prospect-demo.ts`): what it returns goes through the same validation as a file.
 */
export function loadClientBuild(clientId: string, repoRoot: string, adapt?: (raw: unknown) => unknown): ClientBuild {
  if (!CLIENT_ID.test(clientId)) throw new ClientBuildError(`E3D_CLIENT invalide : ${JSON.stringify(clientId)}`);
  const configPath = resolve(repoRoot, 'configs/clients', clientId, 'config.json');
  const read = readJson(configPath, 'Configuration du client');
  const rawClient = adapt ? adapt(read) : read;
  const trade = typeof rawClient === 'object' && rawClient !== null ? (rawClient as { trade?: unknown }).trade : undefined;
  if (typeof trade !== 'string' || !/^[a-z0-9-]+$/.test(trade)) {
    throw new ClientBuildError(`Configuration du client : champ « trade » absent ou invalide (${configPath})`);
  }
  const templatePath = resolve(repoRoot, 'configs/templates', `${trade}.json`);
  const checkedTemplate = validateTemplate(readJson(templatePath, 'Template du métier'));
  if (!checkedTemplate.ok) throw new ClientBuildError(`Template « ${trade} » invalide :\n${issuesText(checkedTemplate.issues)}`);
  const template = checkedTemplate.value;

  const checkedClient = validateClientConfig(rawClient, { template });
  if (!checkedClient.ok) throw new ClientBuildError(`Configuration « ${clientId} » invalide :\n${issuesText(checkedClient.issues)}`);
  const client = checkedClient.value;
  if (client.clientId !== clientId) {
    throw new ClientBuildError(`Configuration « ${clientId} » : clientId « ${client.clientId} » différent du nom du dossier.`);
  }

  const warnings = [...checkedTemplate.warnings, ...checkedClient.warnings].map((issue) => `${issue.path} : ${issue.message}`);

  const turnstileSiteKey = client.turnstile?.siteKey;
  if (!turnstileSiteKey) {
    throw new ClientBuildError(`Configuration « ${clientId} » : turnstile.siteKey est obligatoire pour construire l'estimateur.`);
  }
  if (TURNSTILE_TEST_KEYS.has(turnstileSiteKey) && !clientId.startsWith('demo-')) {
    throw new ClientBuildError(`Configuration « ${clientId} » : clé de site Turnstile de test, réservée aux démonstrations.`);
  }

  // Legal texts and consents are computed once here: a config that cannot produce them must not ship.
  const addressSuggestions = usesAddressSuggestions(template);
  try {
    // A dated aid is shown with its schedule date: check the mention with the date of the schedules in force.
    const aidsScheduleDate = configAidsScheduleDate(template, client, resolveToday());
    requiredMentions(template, client, {
      ...(aidsScheduleDate ? { aidsScheduleDate } : { aidsDisplayed: false }),
      dvfUpdatedAt: client.market?.source.updatedAt,
      addressSuggestions,
    });
    consentRequests(template, client);
  } catch (error) {
    throw new ClientBuildError(`Mentions légales impossibles à établir pour « ${clientId} » : ${error instanceof Error ? error.message : String(error)}`);
  }

  const publicDir = clientPublicDir(clientId, repoRoot);
  if (publicDir) {
    const taken = readdirSync(publicDir).filter((name) => RESERVED_PUBLIC_NAMES.has(name));
    if (taken.length > 0) {
      throw new ClientBuildError(`Configuration « ${clientId} » : fichiers réservés dans public/ (${taken.join(', ')}).`);
    }
  }
  const logo = client.brand.logo?.src;
  if (logo !== undefined) {
    if (!LOGO_PATH.test(logo)) {
      throw new ClientBuildError(
        `Configuration « ${clientId} » : brand.logo.src doit être un chemin du dossier public/ du client (par exemple /logo.svg) ; une adresse externe est refusée par la politique de contenu de la page.`,
      );
    }
    const file = publicDir ? resolve(publicDir, `.${logo}`) : null;
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      throw new ClientBuildError(`Configuration « ${clientId} » : logo introuvable, attendu dans configs/clients/${clientId}/public${logo}.`);
    }
  }

  // Option pictures follow the rule of the logo: another host would be a third-party request, refused by the content policy.
  for (const field of Object.values(template.fields)) {
    for (const option of field.options ?? []) {
      if (option.image === undefined) continue;
      if (!LOGO_PATH.test(option.image)) {
        throw new ClientBuildError(
          `Template « ${trade} » : l'image de l'option « ${field.id}.${option.id} » doit être un chemin du dossier public/ du client (par exemple /options/${option.id}.webp).`,
        );
      }
      const file = publicDir ? resolve(publicDir, `.${option.image}`) : null;
      if (!file || !existsSync(file) || !statSync(file).isFile()) {
        throw new ClientBuildError(
          `Configuration « ${clientId} » : image introuvable pour l'option « ${field.id}.${option.id} », attendue dans configs/clients/${clientId}/public${option.image}.`,
        );
      }
    }
  }

  if (!scenePresetOf(template)) warnings.push('scene : aucune vue 3D pour ce métier (préréglage absent ou inconnu).');
  for (const block of template.outputs) {
    if (!KNOWN_RESULT_BLOCKS.includes(block)) warnings.push(`outputs : bloc « ${block} » non pris en charge par l'interface, ignoré.`);
  }
  if (client.analytics !== 'none') warnings.push(`analytics « ${client.analytics} » : mesure d'audience non branchée dans cette version.`);

  const theme = buildTheme(client.brand);
  for (const change of theme.adjusted) {
    warnings.push(`couleur ${change.token} ajustée pour le contraste : ${change.from} -> ${change.to}`);
  }
  const themeCss = `:root{${Object.entries(theme.vars)
    .map(([name, value]) => `${name}:${value}`)
    .join(';')}}`;
  if (/[<>{}]/.test(themeCss.slice(6, -1))) throw new ClientBuildError('Thème : valeur de couleur ou de police inattendue.');

  const publicClient = toPublicClient(client);
  return {
    clientId,
    template,
    publicClient,
    turnstileSiteKey,
    // Demonstrations must not be indexed by search engines, nor any page built on sales data (DVF).
    // The address suggestions are the only third-party calls of the page besides the anti-robot check.
    headers: buildHeadersFile(client, {
      ...(clientId.startsWith('demo-') || template.family === 'immobilier' ? { robots: 'noindex, nofollow' } : {}),
      ...(addressSuggestions ? { extraCsp: { 'connect-src': [GEOCODING_ORIGIN] } } : {}),
    }),
    robots: ROBOTS_TXT,
    estimatorData: {
      fileName: ESTIMATOR_DATA_PATH.slice(1),
      source: JSON.stringify({ format: ESTIMATOR_DATA_FORMAT, template, client: publicClient }),
    },
    page: {
      title: ui.app.documentTitle(template.label, client.brand.name),
      description: ui.app.description(template.label, client.brand.name),
      noScript: ui.app.noScript(client.brand.name),
      themeColor: theme.vars['--e3d-page'] ?? '#ffffff',
      themeCss,
    },
    warnings,
  };
}

export type DevLeadMode = 'ok' | 'fail' | 'slow';

/**
 * Answer of the simulated `/api/lead` of the dev server. Same checks as the real Function on the
 * shape of the request, but nothing is sent anywhere.
 */
export function devLeadAnswer(body: unknown, mode: DevLeadMode): { status: number; body: unknown } {
  const checked = validateSubmission(body);
  if (!checked.ok) return { status: 400, body: { ok: false, error: 'invalid' } };
  if (checked.value.hp !== '' || checked.value.elapsedMs < 3000) return { status: 400, body: { ok: false, error: 'spam' } };
  if (mode === 'fail') return { status: 502, body: { ok: false, error: 'delivery-failed' } };
  return { status: 200, body: { ok: true, reference: createReference() } };
}
