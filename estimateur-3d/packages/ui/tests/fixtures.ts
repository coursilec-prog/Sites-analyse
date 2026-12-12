/** The four demonstrations of the repository, validated the way the build validates them. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateClientConfig, validateTemplate } from '@e3d/core';
import type { ClientConfig, TradeTemplate } from '@e3d/core';

const root = fileURLToPath(new URL('../../..', import.meta.url));

export const DEMO_IDS = ['demo-pergola', 'demo-carport', 'demo-veranda', 'demo-cloture', 'demo-pac', 'demo-climatisation', 'demo-photovoltaique'] as const;

export interface DemoFixture {
  id: string;
  template: TradeTemplate;
  client: ClientConfig;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(`${root}/${path}`, 'utf8')) as unknown;
}

export function loadDemo(id: string): DemoFixture {
  const rawClient = readJson(`configs/clients/${id}/config.json`) as { trade: string };
  const template = validateTemplate(readJson(`configs/templates/${rawClient.trade}.json`));
  if (!template.ok) throw new Error(`template ${rawClient.trade}: ${JSON.stringify(template.issues)}`);
  const client = validateClientConfig(rawClient, { template: template.value });
  if (!client.ok) throw new Error(`client ${id}: ${JSON.stringify(client.issues)}`);
  return { id, template: template.value, client: client.value };
}

export const demos: DemoFixture[] = DEMO_IDS.map(loadDemo);

/** Answers that complete every step before the contact form, on top of the defaults. */
export const COMPLETE_ANSWERS = { cp: '69003', logementPlus2Ans: true, delai: 'moins-3-mois' } as const;
