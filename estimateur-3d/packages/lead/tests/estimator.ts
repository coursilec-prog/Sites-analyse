/**
 * Estimator data for the server-side recomputation: a demonstration of the repository, made public
 * the way the build does it, and a lead built the way the page builds it. Fictitious data only.
 */
import {
  buildLead,
  getDefaults,
  resolveFieldOptions,
  validateJourney,
  type ClientConfig,
  type EstimatorInput,
  type FieldDef,
  type Lead,
  type TradeTemplate,
} from '@e3d/core';
import { makeConsentProofs } from '@e3d/legal';
import demoPergola from '../../../configs/clients/demo-pergola/config.json';
import pergola from '../../../configs/templates/pergola.json';
import type { AssetsBinding } from '../src/index';
import { ESTIMATOR_DATA_FORMAT } from '../src/recompute';
import { FIXED_NOW, ORIGIN, PERSON } from './fixtures';

export interface Demo {
  template: TradeTemplate;
  /** Public configuration, on the host of the test origin. */
  client: ClientConfig;
}

/** The pergola demonstration (a fresh copy on each call). */
export function loadDemo(): Demo {
  const template = structuredClone(pergola) as unknown as TradeTemplate;
  const full = structuredClone(demoPergola) as unknown as ClientConfig;
  const { webhook: _webhook, sheet: _sheet, ...leads } = full.leads;
  const client: ClientConfig = {
    ...full,
    leads: { ...leads, recipients: [] },
    domain: { ...full.domain, host: new URL(ORIGIN).hostname },
  };
  return { template, client };
}

/** The same demonstration, with the confirmation to the prospect announced by the page. */
export function withConfirmation(demo: Demo): Demo {
  return { ...demo, client: { ...demo.client, leads: { ...demo.client.leads, confirmationToProspect: true } } };
}

/** Content of `e3d-estimator.json`, as the build writes it. */
export function estimatorFile(demo: Demo): unknown {
  return { format: ESTIMATOR_DATA_FORMAT, template: demo.template, client: demo.client };
}

/** `ASSETS` binding that serves one body for every path, and records the paths asked for. */
export function assetsServing(
  body: unknown | ((url: string) => Response | Promise<Response>),
  status = 200,
): AssetsBinding & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetch: async (url: string) => {
      urls.push(url);
      if (typeof body === 'function') return (body as (url: string) => Response | Promise<Response>)(url);
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    },
  };
}

function sample(field: FieldDef, client: ClientConfig): unknown {
  switch (field.type) {
    case 'cards':
    case 'select':
    case 'color':
      return resolveFieldOptions(field, client)[0]?.id;
    case 'cards-multi':
      return [resolveFieldOptions(field, client)[0]?.id];
    case 'slider':
    case 'stepper':
      return field.min ?? 1;
    case 'toggle':
      return true;
    case 'postcode':
      return '69003';
    case 'address':
      return '1 rue Fictive';
    default:
      return [];
  }
}

/** A complete set of answers: the defaults, then a valid value for each field still in error. */
export function completeAnswers({ template, client }: Demo): EstimatorInput {
  let input = getDefaults(template, client);
  for (let pass = 0; pass < 10; pass += 1) {
    const { errors } = validateJourney(template, input, client, { skipContact: true });
    const ids = Object.keys(errors);
    if (ids.length === 0) return input;
    for (const id of ids) {
      const field = template.fields[id];
      if (field) input = { ...input, [id]: sample(field, client) };
    }
  }
  throw new Error(`no complete answers for ${template.id}`);
}

/** The lead the page sends for these answers, built 30 s before the fixed clock of the Function. */
export function pageLead(demo: Demo, answers: EstimatorInput = completeAnswers(demo)): Lead {
  const now = new Date(FIXED_NOW - 30_000);
  return buildLead({
    template: demo.template,
    client: demo.client,
    input: answers,
    contact: {
      firstName: PERSON.firstName,
      lastName: PERSON.lastName,
      email: PERSON.email,
      phone: PERSON.phone,
      message: PERSON.message,
    },
    consents: makeConsentProofs({ recontact: true, phone: true }, demo.client, demo.template, now),
    source: { page: `${ORIGIN}/`, embed: false },
    now,
  });
}
