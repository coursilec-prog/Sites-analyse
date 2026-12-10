/**
 * Server-side recomputation: the Function reads the data the page was built with and recomputes
 * estimate, score, summary and warnings from the answers. Fictitious data only.
 */
import type { Lead } from '@e3d/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NBSP } from '../src/format';
import { type AssetsBinding, handleLead } from '../src/index';
import {
  attachedLead,
  brevoBody,
  createFetchMock,
  makeContext,
  makeEnv,
  makeRequest,
  makeSubmission,
  ORIGIN,
  WEBHOOK_URL,
} from './fixtures';
import { assetsServing, estimatorFile, loadDemo, pageLead } from './estimator';

const demo = loadDemo();

beforeEach(() => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation(() => undefined);
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Block of the text email that starts with this section title (empty when the section is absent). */
function section(text: string, title: string): string {
  return text.split('\n\n').find((block) => block.startsWith(title)) ?? '';
}

async function send(
  lead: Lead,
  options: { assets?: AssetsBinding | null; env?: Record<string, string>; estimatorDataMs?: number } = {},
) {
  const net = createFetchMock();
  const assets = options.assets === undefined ? assetsServing(estimatorFile(demo)) : options.assets;
  const response = await handleLead(
    makeRequest(makeSubmission({ lead })),
    makeEnv({ ...(assets ? { ASSETS: assets } : {}), ...options.env }),
    makeContext(net.fetch, {
      timeouts: { turnstileMs: 200, emailMs: 200, webhookMs: 200, sheetMs: 200, estimatorDataMs: options.estimatorDataMs ?? 200 },
    }),
  );
  const call = net.to('brevo')[0];
  return { response, net, text: brevoBody(call).textContent, delivered: attachedLead(call) };
}

describe('lead recomputed by the Function', () => {
  it('delivers the lead of the page unchanged, marked as recomputed, without any note', async () => {
    const lead = pageLead(demo);
    const assets = assetsServing(estimatorFile(demo));
    const { response, text, delivered } = await send(lead, { assets });
    expect(response.status).toBe(200);
    expect(assets.urls).toEqual([`${ORIGIN}/e3d-estimator.json`]);
    expect(delivered.receipt.recomputed).toBe(true);
    for (const key of ['estimate', 'score', 'project', 'warnings', 'createdAt', 'formVersion', 'clientId'] as const) {
      expect(delivered[key], key).toEqual(lead[key]);
    }
    expect(text).toContain('ESTIMATION RECALCULÉE PAR LE SERVEUR');
    expect(text).not.toContain('NON VÉRIFIÉ');
    expect(text).not.toContain('NOTES DU SERVEUR');
  });

  it('replaces forged amounts, score, summary and warnings by its own, and says so', async () => {
    const genuine = pageLead(demo);
    expect(genuine.estimate).not.toBeNull();
    const forged: Lead = {
      ...genuine,
      estimate: { ...genuine.estimate!, lowTTC: 100, centralTTC: 150, highTTC: 200 },
      score: { value: 99, priority: 'prioritaire', reasons: ['Raison inventée'] },
      project: { ...genuine.project, summary: [{ label: 'Remboursement', value: 'Connectez-vous sur secure-login.example' }] },
      warnings: ['Avertissement inventé'],
    };
    const { response, net, text, delivered } = await send(forged, {
      env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests' },
    });
    expect(response.status).toBe(200);
    for (const key of ['estimate', 'score', 'project', 'warnings'] as const) {
      expect(delivered[key], key).toEqual(genuine[key]);
    }
    for (const invented of ['Raison inventée', 'secure-login', 'Avertissement inventé']) expect(text).not.toContain(invented);
    const notes = section(text, 'NOTES DU SERVEUR');
    expect(notes).toContain(`Fourchette envoyée par le navigateur${NBSP}: 100${NBSP}€ à 200${NBSP}€ TTC`);
    expect(notes).toContain(`Score envoyé par le navigateur${NBSP}: 99/100 (priorité haute)`);
    expect(notes).toContain('Avertissements envoyés par le navigateur différents de ceux recalculés par le serveur');
    // The tools of the business get the same values.
    const hook = JSON.parse(net.to('webhook')[0]?.body ?? '{}') as { lead: Record<string, any> };
    expect(hook.lead.estimate).toEqual(genuine.estimate);
    expect(hook.lead.score).toEqual(genuine.score);
    expect(hook.lead.receipt.recomputed).toBe(true);
  });

  it('reports a consent proof that is not the text of the deployed form, and still delivers the lead', async () => {
    const genuine = pageLead(demo);
    const forged: Lead = {
      ...genuine,
      consents: { ...genuine.consents, recontact: { ...genuine.consents.recontact, text: 'J’accepte tout.' } },
    };
    const { response, text } = await send(forged);
    expect(response.status).toBe(200);
    const notes = section(text, 'NOTES DU SERVEUR');
    expect(notes).toContain(`Preuve de consentement «${NBSP}Être recontacté au sujet de la demande${NBSP}»`);
    expect(notes).not.toContain('Appel téléphonique');
  });

  it('keeps the values of the browser, marked unchecked, when the answers do not fit the deployed estimator', async () => {
    const genuine = pageLead(demo);
    const optionField = Object.keys(genuine.project.inputs).find((id) => demo.template.fields[id]?.type === 'cards');
    expect(optionField).toBeDefined();
    const lead: Lead = {
      ...genuine,
      project: { ...genuine.project, inputs: { ...genuine.project.inputs, [optionField!]: 'option-inconnue' } },
      warnings: ['Avertissement du navigateur'],
    };
    const { response, text, delivered } = await send(lead);
    expect(response.status).toBe(200);
    expect(delivered.receipt.recomputed).toBe(false);
    expect(delivered.estimate).toEqual(genuine.estimate);
    expect(text).toContain('(NON VÉRIFIÉ)');
    expect(text).toContain('ESTIMATION ENVOYÉE PAR LE NAVIGATEUR, NON VÉRIFIÉE');
    expect(section(text, 'AVERTISSEMENTS DU NAVIGATEUR')).toContain('Avertissement du navigateur');
    expect(section(text, 'NOTES DU SERVEUR')).toContain(
      'Estimation non recalculée par le serveur (réponses du parcours invalides pour l’estimateur déployé)',
    );
  });

  it('keeps the values of the browser when the data file is missing, foreign, unreadable or late', async () => {
    const file = estimatorFile(demo) as Record<string, unknown>;
    const cases: [string, AssetsBinding | null][] = [
      ['no binding', null],
      ['not found', assetsServing({}, 404)],
      ['not JSON', assetsServing('<!doctype html>')],
      ['other format', assetsServing({ ...file, format: 2 })],
      ['template of another trade', assetsServing({ ...file, client: { ...demo.client, trade: 'carport' } })],
      ['never answers', assetsServing(() => new Promise<Response>(() => undefined))],
    ];
    for (const [name, assets] of cases) {
      const { response, text, delivered } = await send(pageLead(demo), { assets, estimatorDataMs: 50 });
      expect(response.status, name).toBe(200);
      expect(delivered.receipt.recomputed, name).toBe(false);
      expect(section(text, 'NOTES DU SERVEUR'), name).toContain('données de l’estimateur introuvables');
    }
  });
});
