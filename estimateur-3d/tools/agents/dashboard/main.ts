/**
 * Dashboard page. Every string from the data (company names, emails, replies, drafts) is set with
 * `textContent`: no `innerHTML`, nothing is ever interpreted as markup.
 */
interface Overview {
  mode: string;
  companies: Record<string, number>;
  contacts: { total: number; verified: number };
  campaigns: Record<string, number>;
  repliesPending: number;
  suppression: number;
  deliverability: { verdict: string; reasons: string; window: string } | null;
  sendingPaused: string | null;
  spend: { month: string; spentUsd: number; capUsd: number };
  runs: { job: string; mode: string; status: string; startedAt: string; costUsd: number }[];
}

interface Batch {
  id: string;
  trade: string;
  origin: string;
  template: { step: number; delayDays: number; subject: string; body: string }[];
  leads: { company: string; email: string; verification: string; firstSubject: string; firstBody: string }[];
}

interface Reply {
  id: number;
  company: string;
  receivedAt: string;
  class: string;
  classifiedBy: string;
  excerpt: string;
  draft: string | null;
}

const token = document.querySelector<HTMLMetaElement>('meta[name="e3d-token"]')?.content ?? '';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function byId(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(id);
  return node;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${path} : ${response.status}`);
  return (await response.json()) as T;
}

async function post(path: string): Promise<void> {
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-e3d-token': token }, body: '{}' });
  const body = (await response.json()) as { message?: string; error?: string };
  byId('status').textContent = body.message ?? body.error ?? '';
  await refresh();
}

const number = (n: number): string => n.toLocaleString('fr-FR');

function renderOverview(data: Overview): void {
  byId('mode').textContent = data.mode === 'simulation' ? 'Mode simulation : aucun envoi réel.' : 'Mode réel.';
  const kpis = byId('kpis');
  kpis.replaceChildren();
  const add = (label: string, value: string, alert = false): void => {
    const box = el('div');
    box.append(el('dt', label), el('dd', value, alert ? 'alert' : undefined));
    kpis.append(box);
  };
  for (const [status, n] of Object.entries(data.companies)) add(`Entreprises : ${status}`, number(n));
  add('Adresses vérifiées', `${number(data.contacts.verified)} sur ${number(data.contacts.total)}`);
  for (const [status, n] of Object.entries(data.campaigns)) add(`Lots : ${status}`, number(n));
  add('Réponses à traiter', number(data.repliesPending), data.repliesPending > 0);
  add('Liste de suppression', number(data.suppression));
  add('Délivrabilité', data.deliverability ? `${data.deliverability.verdict} (${data.deliverability.reasons})` : 'pas encore mesurée', data.deliverability?.verdict === 'stop');
  add('Envois', data.sendingPaused ? `suspendus : ${data.sendingPaused}` : 'autorisés', data.sendingPaused !== null);
  add(`Dépense ${data.spend.month}`, `${data.spend.spentUsd.toFixed(2)} sur ${data.spend.capUsd.toFixed(2)} USD`, data.spend.spentUsd >= data.spend.capUsd);
  const body = byId('runs').querySelector('tbody');
  body?.replaceChildren(
    ...data.runs.map((run) => {
      const row = el('tr');
      row.append(el('td', run.job), el('td', run.mode), el('td', run.status), el('td', run.startedAt), el('td', run.costUsd.toFixed(4)));
      return row;
    }),
  );
}

function renderBatches(batches: Batch[]): void {
  const root = byId('batches');
  root.replaceChildren();
  if (batches.length === 0) root.append(el('p', 'Aucun lot en attente.'));
  for (const batch of batches) {
    const card = el('article');
    card.dataset.batch = batch.id;
    card.append(el('h3', `${batch.id} (${batch.leads.length} entreprise(s))`));
    for (const step of batch.template) {
      card.append(el('h4', `Email ${step.step}, après ${step.delayDays} jour(s) : ${step.subject}`), el('pre', step.body));
    }
    const list = el('ul');
    for (const lead of batch.leads) list.append(el('li', `${lead.company} · ${lead.email} (${lead.verification}) · ${lead.firstSubject}`));
    card.append(el('h4', 'Destinataires'), list);
    const approve = el('button', 'Approuver le lot');
    approve.type = 'button';
    approve.addEventListener('click', () => void post(`/api/batches/${encodeURIComponent(batch.id)}/approve`));
    const reject = el('button', 'Rejeter le lot');
    reject.type = 'button';
    reject.addEventListener('click', () => void post(`/api/batches/${encodeURIComponent(batch.id)}/reject`));
    card.append(approve, reject);
    root.append(card);
  }
}

function renderReplies(replies: Reply[]): void {
  const root = byId('replies');
  root.replaceChildren();
  if (replies.length === 0) root.append(el('p', 'Aucune réponse en attente.'));
  for (const reply of replies) {
    const card = el('article');
    card.dataset.reply = String(reply.id);
    card.append(el('h3', `${reply.company} · ${reply.class} (${reply.classifiedBy}) · ${reply.receivedAt}`), el('h4', 'Message reçu'), el('pre', reply.excerpt));
    if (reply.draft) {
      card.append(el('h4', 'Brouillon de réponse'), el('pre', reply.draft));
      const approve = el('button', 'Approuver le brouillon');
      approve.type = 'button';
      approve.addEventListener('click', () => void post(`/api/replies/${reply.id}/approve`));
      card.append(approve);
    } else {
      card.append(el('p', 'Pas de brouillon : répondez vous-même depuis la boîte d’envoi.'));
    }
    const reject = el('button', 'Classer sans suite');
    reject.type = 'button';
    reject.addEventListener('click', () => void post(`/api/replies/${reply.id}/reject`));
    card.append(reject);
    root.append(card);
  }
}

async function refresh(): Promise<void> {
  const [overview, batches, replies] = await Promise.all([getJson<Overview>('/api/overview'), getJson<Batch[]>('/api/batches'), getJson<Reply[]>('/api/replies')]);
  renderOverview(overview);
  renderBatches(batches);
  renderReplies(replies);
  document.body.dataset.ready = 'true';
}

void refresh().catch((error: unknown) => {
  byId('status').textContent = `Erreur : ${error instanceof Error ? error.message : String(error)}`;
});
