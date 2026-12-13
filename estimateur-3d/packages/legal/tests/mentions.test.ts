// banned-claims: ignore-file
import { describe, expect, it } from 'vitest';
import {
  CREDIT_SIMULATION_LABEL,
  CREDIT_WARNING,
  FRANCE_RENOV_BANNER_TEXT,
  FRANCE_RENOV_TEXT,
  FRANCE_RENOV_URL,
  IMMO_RANGE_MENTION,
  LegalConfigError,
  MAPRIMEADAPT_TEXT,
  NBSP,
  PDF_TITLE,
  POOL_SAFETY_MENTION,
  TOWN_HALL_SUFFIX,
  aidsMention,
  assertNoForbiddenWording,
  complianceWarnings,
  creditDisplay,
  dvfMention,
  estimationMention,
  formatEuro,
  franceRenovBanner,
  mentionsAt,
  requiredMentions,
  typographyIssues,
  withTownHallSuffix,
} from '../src/index';
import { makeClient, makeTemplate } from './fixtures';

const ids = (mentions: { id: string }[]) => mentions.map((mention) => mention.id);
const figures = { amount: 10000, taegPercent: 6.42, months: 48, monthlyPayment: 236.55, totalCost: 1354.4 };

describe('exact texts', () => {
  it('estimation mention, character for character', () => {
    expect(estimationMention('Atelier Test')).toBe(
      'Estimation indicative et non contractuelle, établie à partir des informations saisies. ' +
        `Ni une offre, ni un devis${NBSP}: le prix définitif sera fixé par un devis détaillé après visite technique. ` +
        'Seul un devis écrit et signé engage Atelier Test.',
    );
    expect(() => estimationMention('  ')).toThrow(LegalConfigError);
  });

  it("France Rénov' banner: brief sentence, official ending, exact URL", () => {
    expect(FRANCE_RENOV_TEXT).toBe(
      'Avant de vous engager, le service public vous informe gratuitement pour préparer et sécuriser votre projet',
    );
    expect(FRANCE_RENOV_BANNER_TEXT).toBe(`${FRANCE_RENOV_TEXT}${NBSP}: www.france-renov.gouv.fr`);
    expect(FRANCE_RENOV_URL).toBe('https://france-renov.gouv.fr/servicepublic');
    expect(franceRenovBanner()).toMatchObject({ text: FRANCE_RENOV_BANNER_TEXT, href: FRANCE_RENOV_URL });
  });

  it('credit warning and label', () => {
    expect(CREDIT_WARNING).toBe(`Attention${NBSP}! Un crédit coûte de l'argent et doit être remboursé.`);
    expect(CREDIT_SIMULATION_LABEL).toBe("simulation indicative, ce n'est pas une offre de crédit");
  });

  it('aids mention with its date, with or without the RGE sentence', () => {
    expect(aidsMention('2026-12-01')).toBe(
      "Aides estimées selon le barème en vigueur au 01/12/2026, sous réserve d'éligibilité. Entreprise RGE requise.",
    );
    expect(aidsMention('2026-12-01', { rgeRequired: false })).toBe(
      "Aides estimées selon le barème en vigueur au 01/12/2026, sous réserve d'éligibilité.",
    );
    expect(() => aidsMention('01/12/2026')).toThrow(LegalConfigError);
    expect(() => aidsMention('2026-02-30')).toThrow(LegalConfigError);
  });

  it('real estate, pool, planning and MaPrimeAdapt texts', () => {
    expect(IMMO_RANGE_MENTION).toBe('Fourchette indicative produite automatiquement, ni expertise ni avis de valeur signé.');
    expect(dvfMention('2026-10-15')).toBe(
      `Données${NBSP}: Demandes de valeurs foncières (DGFiP), Licence Ouverte 2.0, mise à jour du 15/10/2026.`,
    );
    expect(POOL_SAFETY_MENTION).toBe(
      "Toute piscine enterrée non close doit être équipée d'au moins un dispositif de sécurité normalisé (NF P90-306 à 309).",
    );
    expect(TOWN_HALL_SUFFIX).toBe('à confirmer auprès de votre mairie (PLU)');
    expect(withTownHallSuffix('Déclaration préalable')).toBe('Déclaration préalable, à confirmer auprès de votre mairie (PLU)');
    expect(MAPRIMEADAPT_TEXT).toBe("assistance à maîtrise d'ouvrage obligatoire, ne pas commencer les travaux avant l'accord");
    expect(PDF_TITLE).toBe('Estimation budgétaire');
  });
});

describe('creditDisplay', () => {
  it('shows nothing in mode none, even when figures are passed', () => {
    expect(creditDisplay({ mode: 'none' })).toBeNull();
    expect(creditDisplay({ mode: 'none' }, figures)).toBeNull();
  });

  it('requires TAEG, duration, total cost and monthly instalment together', () => {
    expect(() => creditDisplay({ mode: 'illustrative' })).toThrow(LegalConfigError);
    for (const key of ['taegPercent', 'months', 'monthlyPayment', 'totalCost'] as const) {
      expect(() => creditDisplay({ mode: 'illustrative' }, { ...figures, [key]: undefined })).toThrow(key);
    }
    expect(() => creditDisplay({ mode: 'illustrative' }, { ...figures, months: 47.5 })).toThrow(LegalConfigError);
  });

  it('formats every mandatory figure and promises nothing', () => {
    const display = creditDisplay({ mode: 'illustrative' }, figures);
    expect(display?.warning).toBe(CREDIT_WARNING);
    expect(display?.label.toLowerCase()).toContain(CREDIT_SIMULATION_LABEL);
    expect(display?.lines).toEqual([
      `Montant emprunté${NBSP}: 10${NBSP}000${NBSP}€`,
      `TAEG${NBSP}: 6,42${NBSP}%`,
      `Durée${NBSP}: 48 mois`,
      `Mensualité${NBSP}: 236,55${NBSP}€`,
      `Coût total du crédit${NBSP}: 1${NBSP}354,40${NBSP}€`,
      `Montant total dû${NBSP}: 11${NBSP}354,40${NBSP}€`,
    ]);
    expect(creditDisplay({ mode: 'partner', lender: 'Banque Test' }, figures)?.lender).toBe('Banque Test');
    expect(formatEuro(945)).toBe(`945${NBSP}€`);
  });
});

describe('requiredMentions', () => {
  it('always returns the estimation mention, locked, under the price and in the PDF footer', () => {
    const mentions = requiredMentions(makeTemplate('exterieur'), makeClient());
    expect(ids(mentions)).toEqual(['estimation-indicative', 'rgpd-notice']);
    expect(mentions[0]).toMatchObject({ placement: 'under-price', alsoIn: ['pdf-footer'], locked: true });
    expect(mentions[0]?.text).toBe(estimationMention('Atelier Test'));
    expect(ids(requiredMentions(makeTemplate('exterieur', []), makeClient()))).toContain('estimation-indicative');
    expect(ids(mentionsAt(mentions, 'pdf-footer'))).toEqual(['estimation-indicative']);
  });

  it('moves the estimation mention to the result when the price is hidden', () => {
    const [mention] = requiredMentions(makeTemplate('interieur'), makeClient({ flags: { hidePrice: true } }));
    expect(mention).toMatchObject({ id: 'estimation-indicative', placement: 'result', locked: true });
  });

  it("locks the France Rénov' banner for the energy family, whatever the client flag", () => {
    const mentions = requiredMentions(makeTemplate('energie'), makeClient({ trade: 'pac', flags: { franceRenov: false } }));
    expect(mentions[0]).toMatchObject({
      id: 'france-renov',
      placement: 'banner-top',
      locked: true,
      text: FRANCE_RENOV_BANNER_TEXT,
      href: FRANCE_RENOV_URL,
    });
  });

  it("keeps the France Rénov' banner removable for the other families", () => {
    const template = makeTemplate('bati', ['estimation-indicative', 'france-renov']);
    const shown = requiredMentions(template, makeClient({ flags: { franceRenov: true } }));
    expect(shown[0]).toMatchObject({ id: 'france-renov', locked: false });
    expect(ids(requiredMentions(template, makeClient({ flags: { franceRenov: false } })))).not.toContain('france-renov');
    expect(complianceWarnings(template, makeClient()).map((warning) => warning.code)).toContain('france-renov-off');
  });

  it('adds nothing about credit in mode none', () => {
    const template = makeTemplate('exterieur', ['estimation-indicative', 'credit']);
    const mentions = requiredMentions(template, makeClient(), { credit: figures });
    expect(ids(mentions).filter((id) => id.startsWith('credit'))).toEqual([]);
    expect(mentions.map((mention) => mention.text).join(' ')).not.toMatch(/crédit|mensualité|TAEG/i);
  });

  it('adds the warning and the simulation label when a credit mode is active', () => {
    const client = makeClient({ flags: { credit: { mode: 'illustrative' } } });
    const mentions = requiredMentions(makeTemplate('exterieur'), client, { credit: figures });
    const warning = mentions.find((mention) => mention.id === 'credit-warning');
    const simulation = mentions.find((mention) => mention.id === 'credit-simulation');
    expect(warning).toMatchObject({ text: CREDIT_WARNING, locked: true, placement: 'result' });
    expect(simulation?.text.toLowerCase()).toContain(CREDIT_SIMULATION_LABEL);
    for (const part of ['TAEG', 'Durée', 'Mensualité', 'Coût total du crédit']) expect(simulation?.text).toContain(part);
    expect(() => requiredMentions(makeTemplate('exterieur'), client, { credit: { taegPercent: 6.42 } })).toThrow(LegalConfigError);
  });

  it('adds the pool safety mention', () => {
    const mentions = requiredMentions(makeTemplate('bassin', ['estimation-indicative', 'securite-piscine', 'taxe-amenagement']), makeClient({ trade: 'piscine' }));
    expect(mentions.find((mention) => mention.id === 'securite-piscine')).toMatchObject({ text: POOL_SAFETY_MENTION, locked: true });
    expect(mentions.find((mention) => mention.id === 'taxe-amenagement')?.text).toContain(TOWN_HALL_SUFFIX);
  });

  it('requires the fee schedule link and the DVF date for real estate', () => {
    const template = makeTemplate('immobilier', ['estimation-indicative', 'dvf', 'honoraires-immo']);
    const context = { dvfUpdatedAt: '2026-10-15' };
    expect(() => requiredMentions(template, makeClient({ trade: 'immobilier' }), context)).toThrow(/honorairesUrl/);
    const client = makeClient({ trade: 'immobilier', legal: { honorairesUrl: 'https://exemple.test/honoraires' } });
    expect(() => requiredMentions(template, client)).toThrow(/dvfUpdatedAt/);
    const mentions = requiredMentions(template, client, context);
    expect(ids(mentions)).toEqual(['estimation-indicative', 'immo-fourchette', 'dvf', 'honoraires-immo', 'rgpd-notice']);
    expect(mentions.find((mention) => mention.id === 'honoraires-immo')).toMatchObject({
      href: 'https://exemple.test/honoraires',
      locked: true,
    });
    expect(mentions.find((mention) => mention.id === 'dvf')?.text).toBe(dvfMention('2026-10-15'));
  });

  it('dates the aids and adds the RGE sentence only with the rge flag', () => {
    const energy = makeTemplate('energie', ['estimation-indicative', 'france-renov', 'aides-datees', 'rge']);
    expect(() => requiredMentions(energy, makeClient({ trade: 'pac' }))).toThrow(/aidsScheduleDate/);
    const mentions = requiredMentions(energy, makeClient({ trade: 'pac' }), { aidsScheduleDate: '2026-12-01' });
    expect(mentions.find((mention) => mention.id === 'aides')?.text).toBe(aidsMention('2026-12-01'));
    expect(ids(requiredMentions(energy, makeClient({ trade: 'pac' }), { aidsDisplayed: false }))).not.toContain('aides');

    const bathroom = makeTemplate('interieur', ['estimation-indicative', 'maprimeadapt', 'aides-datees']);
    const adapted = requiredMentions(bathroom, makeClient({ trade: 'salle-de-bain' }), { aidsScheduleDate: '2026-12-01' });
    expect(adapted.find((mention) => mention.id === 'aides')?.text).not.toContain('RGE');
    expect(adapted.find((mention) => mention.id === 'maprimeadapt')?.text).toContain(MAPRIMEADAPT_TEXT);
    // No aid computed (age or income not given, not eligible): neither the dated aids nor MaPrimeAdapt'.
    const none = ids(requiredMentions(bathroom, makeClient({ trade: 'salle-de-bain' }), { aidsDisplayed: false }));
    expect(none).not.toContain('maprimeadapt');
    expect(none).not.toContain('aides');
  });

  it('orders the list by placement and ends with the privacy notice of the form', () => {
    const template = makeTemplate('energie', ['estimation-indicative', 'urbanisme', 'aides-datees', 'rge']);
    const client = makeClient({ trade: 'photovoltaique', flags: { credit: { mode: 'illustrative' } } });
    const mentions = requiredMentions(template, client, { aidsScheduleDate: '2026-12-01' });
    expect(mentions.map((mention) => mention.placement)).toEqual(
      ['banner-top', 'under-price', 'result', 'result', 'result', 'result', 'form'],
    );
    expect(mentions.at(-1)).toMatchObject({ id: 'rgpd-notice', href: 'https://exemple.test/confidentialite', locked: true });
  });

  it('exports only clean texts: typography and no forbidden wording', () => {
    const template = makeTemplate('energie', [
      'estimation-indicative', 'france-renov', 'credit', 'urbanisme', 'taxe-amenagement', 'securite-piscine',
      'aides-datees', 'rge', 'demarchage-interdit', 'dvf', 'honoraires-immo', 'opt-in-telephone', 'maprimeadapt',
    ]);
    const client = makeClient({
      trade: 'pac',
      legal: { honorairesUrl: 'https://exemple.test/honoraires' },
      flags: { credit: { mode: 'partner', lender: 'Banque Test' } },
    });
    const mentions = requiredMentions(template, client, { aidsScheduleDate: '2026-12-01', dvfUpdatedAt: '2026-10-15', credit: figures });
    expect(mentions).toHaveLength(12);
    for (const mention of mentions) {
      expect(typographyIssues(mention.text), mention.id).toEqual([]);
      expect(typographyIssues(mention.note ?? ''), mention.id).toEqual([]);
      expect(() => assertNoForbiddenWording(mention.text), mention.id).not.toThrow();
    }
    for (const warning of complianceWarnings(template, client, '2026-12-10')) {
      expect(typographyIssues(warning.message), warning.code).toEqual([]);
      expect(() => assertNoForbiddenWording(warning.message), warning.code).not.toThrow();
    }
  });
});

describe('complianceWarnings', () => {
  it('reminds the phone canvassing ban, the missing or expired RGE label and the credit review', () => {
    const template = makeTemplate('energie', ['estimation-indicative', 'demarchage-interdit', 'rge']);
    expect(complianceWarnings(template, makeClient({ trade: 'pac' })).map((warning) => warning.code)).toEqual([
      'demarchage-interdit',
      'rge-missing',
    ]);
    const client = makeClient({
      trade: 'pac',
      legal: { rge: { domains: ['Pompes à chaleur'], validUntil: '2026-06-30' }, retentionMonths: 48 },
      flags: { credit: { mode: 'partner' } },
    });
    expect(complianceWarnings(template, client, '2026-12-10').map((warning) => warning.code)).toEqual([
      'demarchage-interdit',
      'rge-expired',
      'credit-review',
      'credit-lender-missing',
      'retention-long',
    ]);
  });
});
