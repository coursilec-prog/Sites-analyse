/**
 * Smartlead, the sending platform, behind an adapter that is never connected here. Request builders
 * follow the public API documentation (v1, key passed as `api_key` in the query string, shown as
 * `{clé}`), not checked by a call. In simulation every request is written to
 * `data/campaigns/<id>/push-simulation.jsonl` and nothing leaves the machine.
 */
import type { DataStore } from '../paths';
import type { HttpRequest } from '../web/http';
import { AdapterNotConnectedError } from '../web/http';

export const SMARTLEAD_API = 'https://server.smartlead.ai/api/v1';

export interface SequenceStep {
  step: number;
  delayDays: number;
  subject: string;
  body: string;
}

export interface PushLead {
  email: string;
  companyName: string;
  demoUrl: string;
}

export interface PushBatch {
  campaignId: string;
  name: string;
  steps: SequenceStep[];
  leads: PushLead[];
  mailboxes: { address: string; dailyCap: number }[];
}

export interface PushReceipt {
  externalCampaignId: string;
  requests: number;
}

export interface SmartleadClient {
  push(batch: PushBatch): Promise<PushReceipt>;
}

function call(method: 'GET' | 'POST', path: string, body?: unknown): HttpRequest {
  const url = new URL(`${SMARTLEAD_API}${path}`);
  url.searchParams.set('api_key', '{clé}');
  return { url: url.href, method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) };
}

/** The calls a push needs: campaign, sequence, mailboxes, leads (with their variables), start. */
export function smartleadRequests(batch: PushBatch, externalId = '{campaign_id}'): HttpRequest[] {
  const id = encodeURIComponent(externalId);
  return [
    call('POST', '/campaigns/create', { name: batch.name }),
    call('POST', `/campaigns/${id}/sequences`, {
      sequences: batch.steps.map((step) => ({
        seq_number: step.step,
        seq_delay_details: { delay_in_days: step.delayDays },
        subject: step.subject,
        email_body: step.body,
      })),
    }),
    call('POST', `/campaigns/${id}/email-accounts`, { email_accounts: batch.mailboxes.map((mailbox) => mailbox.address) }),
    call('POST', `/campaigns/${id}/settings`, {
      track_settings: ['DONT_TRACK_EMAIL_OPEN', 'DONT_TRACK_LINK_CLICK'],
      stop_lead_settings: 'REPLY_TO_AN_EMAIL',
      send_as_plain_text: true,
      max_leads_per_day: batch.mailboxes.reduce((sum, mailbox) => sum + mailbox.dailyCap, 0),
    }),
    call('POST', `/campaigns/${id}/leads`, {
      lead_list: batch.leads.map((lead) => ({ email: lead.email, company_name: lead.companyName, custom_fields: { demo_url: lead.demoUrl } })),
      settings: { ignore_global_block_list: false, ignore_unsubscribe_list: false, ignore_duplicate_leads_in_other_campaign: false },
    }),
    call('POST', `/campaigns/${id}/status`, { status: 'START' }),
  ];
}

/** Writes the requests instead of making them. */
export class SimulatedSmartlead implements SmartleadClient {
  constructor(private readonly store: DataStore) {}

  async push(batch: PushBatch): Promise<PushReceipt> {
    const externalCampaignId = `simulation-${batch.campaignId}`;
    const requests = smartleadRequests(batch, externalCampaignId);
    this.store.appendJsonl(
      `campaigns/${batch.campaignId}/push-simulation.jsonl`,
      requests.map((request) => ({ method: request.method, url: request.url, body: request.body ? (JSON.parse(request.body) as unknown) : null })),
    );
    return { externalCampaignId, requests: requests.length };
  }
}

export class SmartleadNotConnected implements SmartleadClient {
  async push(): Promise<PushReceipt> {
    throw new AdapterNotConnectedError('smartlead', 'abonnement Smartlead avec API, clé E3D_SMARTLEAD_KEY, boîtes d’envoi chauffées et accord explicite');
  }
}
