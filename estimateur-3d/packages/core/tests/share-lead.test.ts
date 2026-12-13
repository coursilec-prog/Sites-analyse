import { describe, expect, it } from 'vitest';
import {
  LeadError,
  SCORE_THRESHOLDS,
  SHARE_HASH_PREFIX,
  SHAREABLE_FIELD_TYPES,
  buildLead,
  buildLeadSummary,
  buildShareHash,
  computeEstimate,
  decodeShareState,
  encodeShareState,
  generateOffers,
  parseShareHash,
  priorityFor,
  scoreLead,
  shareableFieldIds,
} from '../src/index';
import type { ConsentProof, TradeTemplate } from '../src/index';
import { TODAY, fixture, plain } from './helpers';

const { template, client } = fixture('pergola');
const veranda = fixture('veranda');

function forge(payload: unknown): string {
  return Buffer.from(typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8').toString('base64url');
}

const contact = { firstName: 'Camille', lastName: 'Exemple', email: 'camille@example.org', phone: '06 12 34 56 78', message: 'Rappel le soir.' };
const fullInput = {
  type: 'bioclimatique',
  largeur: 4.5,
  avancee: 3,
  cotesFermes: 2,
  fermeture: 'store-zip',
  options: ['led', 'capteurs-pluie-vent'],
  sol: 'dalle',
  cp: '69003',
  logementPlus2Ans: true,
  delai: 'moins-3-mois',
  contact,
};

describe('partage par le hash', () => {
  it("fait l'aller-retour sans les coordonnées", () => {
    const encoded = encodeShareState(template, fullInput, client);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    const json = Buffer.from(encoded, 'base64url').toString('utf8');
    expect(json).not.toContain('Camille');
    expect(json).not.toContain('example.org');
    expect(json).not.toContain('contact');
    const decoded = decodeShareState(template, encoded, client);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.input).toMatchObject({ largeur: 4.5, cotesFermes: 2, fermeture: 'store-zip', options: ['led', 'capteurs-pluie-vent'], cp: '69003', logementPlus2Ans: true });
    expect(decoded.input).not.toHaveProperty('contact');
    const original = computeEstimate(template, client, fullInput, { today: TODAY });
    const shared = computeEstimate(template, client, decoded.input, { today: TODAY });
    expect(shared.totals).toEqual(original.totals);

    const hash = buildShareHash(template, fullInput, client);
    expect(hash.startsWith(SHARE_HASH_PREFIX)).toBe(true);
    expect(parseShareHash(template, hash, client)).toEqual(decoded);
    expect(parseShareHash(template, '#autre', client)).toEqual({ ok: false, reason: 'empty' });
    expect(parseShareHash(template, undefined, client)).toEqual({ ok: false, reason: 'empty' });
  });

  it('ne met jamais contact ni address dans la liste blanche', () => {
    const ids = shareableFieldIds(template);
    expect(ids).toContain('largeur');
    expect(ids).not.toContain('contact');
    const withAddress = { ...template, fields: { ...template.fields, adresse: { id: 'adresse', type: 'address' as const, label: 'Adresse', required: false, affects: [] } } };
    expect(shareableFieldIds(withAddress)).not.toContain('adresse');
    const encoded = encodeShareState(withAddress, { ...fullInput, adresse: '12 rue du Test', largeur: 99 });
    const json = Buffer.from(encoded, 'base64url').toString('utf8');
    expect(json).not.toContain('rue du Test');
    // Une valeur invalide n'est pas encodée.
    expect(json).not.toContain('99');
  });

  it('rejette un état forgé', () => {
    const state = (s: Record<string, unknown>, extra: Record<string, unknown> = {}) => forge({ v: 1, t: 'pergola', s, ...extra });
    const reason = (encoded: unknown) => {
      const result = decodeShareState(template, encoded, client);
      return result.ok ? 'ok' : result.reason;
    };
    expect(reason(state({ largeur: 4 }))).toBe('ok');
    // Valeur hors bornes, hors pas, ou de mauvais type.
    expect(reason(state({ largeur: 70 }))).toBe('invalid-value');
    expect(reason(state({ largeur: 4.25 }))).toBe('invalid-value');
    expect(reason(state({ largeur: '4' }))).toBe('invalid-value');
    expect(reason(state({ cotesFermes: 9 }))).toBe('invalid-value');
    expect(reason(state({ logementPlus2Ans: 'true' }))).toBe('invalid-value');
    // Option inconnue, y compris dans une liste.
    expect(reason(state({ type: 'yourte' }))).toBe('invalid-value');
    expect(reason(state({ options: ['led', 'spa'] }))).toBe('invalid-value');
    expect(reason(state({ options: 'led' }))).toBe('invalid-value');
    // Tentative d'injection HTML : aucune chaîne libre n'est acceptée.
    expect(reason(state({ type: '<img src=x onerror=alert(1)>' }))).toBe('invalid-value');
    expect(reason(state({ options: ['<script>alert(1)</script>'] }))).toBe('invalid-value');
    expect(reason(state({ cp: '<b>69' }))).toBe('invalid-value');
    expect(reason(state({ cp: '99999' }))).toBe('invalid-value');
    // Champ hors liste blanche ou inconnu.
    expect(reason(state({ contact: { firstName: 'Mallory', email: 'm@example.org' } }))).toBe('unknown-field');
    expect(reason(state({ note: 'texte libre' }))).toBe('unknown-field');
    expect(reason(forge('{"v":1,"t":"pergola","s":{"__proto__":{"polluted":true}}}'))).toBe('unknown-field');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    // Enveloppe invalide.
    expect(reason(state({}, { extra: 1 }))).toBe('shape');
    expect(reason(forge({ v: 2, t: 'pergola', s: {} }))).toBe('version');
    expect(reason(forge({ v: 1, t: 'carport', s: {} }))).toBe('template');
    expect(reason(forge({ v: 1, t: 'pergola', s: [] }))).toBe('shape');
    expect(reason(forge([1, 2, 3]))).toBe('shape');
    expect(reason(forge('{pas du json'))).toBe('json');
    expect(reason('%%%')).toBe('encoding');
    expect(reason(Buffer.from([0xff, 0xfe, 0xfd]).toString('base64url'))).toBe('encoding');
    expect(reason('')).toBe('empty');
    expect(reason(42)).toBe('empty');
    expect(reason('A'.repeat(5000))).toBe('too-long');
    // Option désactivée par le client.
    const restricted = { options: [{ id: 'type.bois', enabled: false }] };
    expect(decodeShareState(template, state({ type: 'bois' }), restricted)).toMatchObject({ ok: false, reason: 'invalid-value', fieldId: 'type' });
  });
});

describe('offres A/B/C', () => {
  it('chiffre Essentiel, Confort et Premium en ne changeant que la gamme', () => {
    const offers = generateOffers(template, client, fullInput, { today: TODAY });
    expect(offers.map((offer) => offer.label)).toEqual(['Essentiel', 'Confort', 'Premium']);
    expect(offers.map((offer) => offer.optionId)).toEqual(['essentiel', 'confort', 'premium']);
    expect(offers.map((offer) => offer.selected)).toEqual([false, true, false]);
    const prices = offers.map((offer) => offer.estimate.range.centralTTC);
    expect(prices[0]).toBeLessThan(prices[1] ?? 0);
    expect(prices[1]).toBeLessThan(prices[2] ?? 0);
    expect(offers[1]?.estimate.totals).toEqual(computeEstimate(template, client, fullInput, { today: TODAY }).totals);
    for (const offer of offers) expect(offer.input).toMatchObject({ largeur: 4.5, gamme: offer.optionId });
    // Moins de deux gammes actives chez le client : pas de comparaison.
    const oneTier = { ...client, options: [{ id: 'gamme.essentiel', enabled: false }, { id: 'gamme.premium', enabled: false }] };
    expect(generateOffers(template, oneTier, fullInput, { today: TODAY })).toEqual([]);
    const twoTiers = { ...client, options: [{ id: 'gamme.premium', enabled: false }] };
    expect(generateOffers(template, twoTiers, fullInput, { today: TODAY }).map((offer) => offer.tier)).toEqual(['essentiel', 'confort']);
  });
});

describe('scoring du lead', () => {
  const estimate = computeEstimate(template, client, fullInput, { today: TODAY });

  it('note de 0 à 100 avec les seuils prioritaire ≥ 60 et normal ≥ 35', () => {
    expect(SCORE_THRESHOLDS).toEqual({ prioritaire: 60, normal: 35 });
    expect([priorityFor(60), priorityFor(59), priorityFor(35), priorityFor(34)]).toEqual(['prioritaire', 'normal', 'normal', 'faible']);
    const hot = scoreLead({ template, client, input: fullInput, estimate });
    // Délai < 3 mois (30) + parcours complet (12) + email et téléphone (8) + zone desservie (20) + projet ≥ 10 000 € (15).
    expect(hot.value).toBe(85);
    expect(hot.priority).toBe('prioritaire');
    expect(hot.reasons).toHaveLength(5);
    expect(hot.value).toBeLessThanOrEqual(100);
  });

  it('baisse avec un délai lointain, une zone non desservie ou un contact incomplet', () => {
    const base = scoreLead({ template, client, input: fullInput, estimate }).value;
    const later = scoreLead({ template, client, input: { ...fullInput, delai: 'plus-6-mois' }, estimate });
    expect(later.value).toBe(base - 24);
    const mid = scoreLead({ template, client, input: { ...fullInput, delai: '3-6-mois' }, estimate });
    expect(mid.value).toBe(base - 12);
    const outClient = { ...client, regions: { ...client.regions, serviceArea: ['75'] } };
    const out = scoreLead({ template, client: outClient, input: fullInput, estimate: computeEstimate(template, outClient, fullInput, { today: TODAY }) });
    expect(out.value).toBe(base - 20);
    expect(out.reasons.some((text) => text.includes('Hors zone'))).toBe(true);
    const emailOnly = scoreLead({ template, client, input: fullInput, estimate, contact: { firstName: 'Camille', email: 'camille@example.org' } });
    expect(emailOnly.value).toBe(base - 4);
    // Parcours à peine commencé : faible.
    const cold = scoreLead({ template, client, input: {}, estimate: null });
    expect(cold.priority).toBe('faible');
    expect(cold.value).toBeGreaterThanOrEqual(0);
    expect(cold.reasons.some((text) => text.includes('non chiffrée'))).toBe(true);
    // Budget déclaré, pour un template qui pose la question.
    const withBudget = { ...template, fields: { ...template.fields, budget: { id: 'budget', type: 'slider' as const, label: 'Budget', required: false, min: 0, max: 100000, step: 100, affects: ['score' as const] } }, steps: template.steps.map((step) => (step.id === 'projet' ? { ...step, fields: [...step.fields, 'budget'] } : step)) };
    const rich = scoreLead({ template: withBudget, client, input: { ...fullInput, budget: 20000 }, estimate });
    const tight = scoreLead({ template: withBudget, client, input: { ...fullInput, budget: Math.round((estimate.range.lowTTC * 0.85) / 100) * 100 }, estimate });
    const poor = scoreLead({ template: withBudget, client, input: { ...fullInput, budget: 1000 }, estimate });
    expect(rich.value - poor.value).toBe(10);
    expect(tight.value - poor.value).toBe(5);
  });
});

describe('construction du lead', () => {
  const consent = (text: string, granted = true): ConsentProof => ({ granted, text, version: 'pergola@2.0.0', at: '2026-12-10T09:30:00.000Z' });
  const now = new Date('2026-12-10T09:30:00.000Z');
  const args = { template, client, input: fullInput, consents: { recontact: consent("J'accepte d'être recontacté au sujet de ma demande."), phone: consent("J'accepte d'être appelé.") }, now };

  it('produit un lead conforme au contrat', () => {
    const lead = buildLead({ ...args, source: { utm: { utm_source: 'google' }, referrer: 'https://www.entreprise-demo.example/', page: '/pergola', embed: true } });
    expect(lead).toMatchObject({
      schemaVersion: 2,
      formVersion: 'pergola@2.0.0',
      clientId: 'demo-pergola',
      trade: 'pergola',
      createdAt: '2026-12-10T09:30:00.000Z',
      identity: { firstName: 'Camille', lastName: 'Exemple' },
      contact: { email: 'camille@example.org', phone: '06 12 34 56 78', message: 'Rappel le soir.' },
      source: { utm: { utm_source: 'google' }, page: '/pergola', embed: true },
    });
    expect(lead.project).toMatchObject({ postcode: '69003', department: '69', inServiceArea: true });
    expect(lead.project.inputs).not.toHaveProperty('contact');
    expect(lead.project.inputs).toMatchObject({ largeur: 4.5, cp: '69003' });
    const summary = lead.project.summary.map((row) => `${plain(row.label)} : ${plain(row.value)}`);
    expect(summary).toContain('Quel type de pergola ? : Bioclimatique alu');
    expect(summary).toContain('Largeur : 4,5 m');
    expect(summary).toContain('Quelles options ? : LED dans les lames, Capteurs pluie et vent');
    expect(summary).toContain('Votre logement est-il achevé depuis plus de 2 ans ? : Oui');
    expect(summary).toContain('Code postal du chantier : 69003');
    expect(summary.some((row) => row.includes('Camille'))).toBe(false);
    const estimate = computeEstimate(template, client, fullInput, { today: TODAY });
    expect(lead.estimate).toMatchObject({ currency: 'EUR', lowTTC: estimate.range.lowTTC, centralTTC: estimate.range.centralTTC, highTTC: estimate.range.highTTC });
    expect(lead.estimate?.lines).toHaveLength(estimate.lines.length);
    expect(lead.estimate?.notices.some((text) => plain(text).includes('à confirmer auprès de votre mairie (PLU)'))).toBe(true);
    expect(lead.consents.recontact.text).toBe("J'accepte d'être recontacté au sujet de ma demande.");
    expect(lead.consents.phone?.granted).toBe(true);
    expect(lead.consents).not.toHaveProperty('newsletter');
    expect(lead.score).toMatchObject({ value: 85, priority: 'prioritaire' });
    // Les avertissements internes vont à l'entreprise, pas dans ce que voit le visiteur.
    expect(lead.warnings.some((text) => text.includes('non calibrés'))).toBe(true);
    expect(JSON.stringify(lead.estimate)).not.toContain('non calibrés');
    expect(JSON.parse(JSON.stringify(lead))).toEqual(lead);
  });

  it('transmet estimate: null si le client masque le prix ou si le projet est sur devis', () => {
    const hidden = buildLead({ ...args, client: { ...client, flags: { ...client.flags, hidePrice: true } } });
    expect(hidden.estimate).toBeNull();
    expect(hidden.warnings.some((text) => text.includes('Prix masqué'))).toBe(true);
    const quoteOnly = buildLead({ ...args, template: veranda.template, client: veranda.client, input: { projet: 'renovation-toit', cp: '69003', contact } });
    expect(quoteOnly.estimate).toBeNull();
    expect(buildLead({ ...args, estimate: null }).estimate).toBeNull();
    // Récapitulatif d'un parcours incomplet : les champs requis sans réponse sont signalés.
    expect(buildLeadSummary(template, client, {}).find((row) => plain(row.label).startsWith('Code postal'))?.value).toBe('Non précisé');
    expect(buildLeadSummary(template, client, {}).find((row) => plain(row.label).startsWith('Quelles options'))?.value).toBe('Aucune');
  });

  it('résume les pièces par leurs surfaces, sans leur nom', () => {
    const clim = fixture('climatisation');
    const rooms = [{ name: 'Chambre de Camille', area: 12 }, { name: 'Séjour', area: 28.5 }];
    const row = buildLeadSummary(clim.template, clim.client, { pieces: rooms }).find((entry) => entry.label === clim.template.fields['pieces']!.label);
    expect(plain(row!.value)).toBe('2 pièces : 12 m², 28,5 m²');
    expect(row!.value).not.toContain('Camille');
  });

  it('limite le récapitulatif aux types de champs demandés, sans texte libre', () => {
    const withAddress: TradeTemplate = {
      ...template,
      fields: { ...template.fields, adresse: { id: 'adresse', type: 'address' as const, label: 'Adresse du chantier', required: false, affects: [] } },
      steps: template.steps.map((step, index) => (index === 0 ? { ...step, fields: [...step.fields, 'adresse'] } : step)),
    };
    const input = { ...fullInput, adresse: '12 rue Fictive, 69003 Lyon' };
    const all = buildLeadSummary(withAddress, client, input).map((row) => row.value);
    expect(all).toContain('12 rue Fictive, 69003 Lyon');
    const closed = buildLeadSummary(withAddress, client, input, { types: SHAREABLE_FIELD_TYPES });
    expect(closed.map((row) => row.value)).not.toContain('12 rue Fictive, 69003 Lyon');
    expect(closed.map((row) => `${plain(row.label)} : ${plain(row.value)}`)).toContain('Largeur : 4,5 m');
    expect(closed).toHaveLength(all.length - 1);
    const sliderLabels = Object.values(withAddress.fields).filter((field) => field.type === 'slider').map((field) => field.label);
    const sliders = buildLeadSummary(withAddress, client, input, { types: ['slider'] });
    expect(sliders.length).toBeGreaterThan(0);
    for (const row of sliders) expect(sliderLabels).toContain(row.label);
  });

  it('signale une demande hors zone et refuse un lead sans contact ni consentement', () => {
    const outClient = { ...client, regions: { ...client.regions, serviceArea: ['75'] } };
    const out = buildLead({ ...args, client: outClient });
    expect(out.project.inServiceArea).toBe(false);
    expect(plain(out.warnings[0] ?? '')).toBe('Demande hors zone desservie (département 69).');
    expect(buildLead({ ...args, source: {} }).source).toEqual({ embed: false });
    expect(() => buildLead({ ...args, input: { ...fullInput, contact: undefined } })).toThrow(LeadError);
    expect(() => buildLead({ ...args, contact: { firstName: 'Camille' } })).toThrow(LeadError);
    expect(() => buildLead({ ...args, contact: { firstName: 'Camille', email: 'x' } })).toThrow(LeadError);
    expect(() => buildLead({ ...args, consents: { recontact: consent('Texte', false) } })).toThrow(/consentement/);
  });
});
