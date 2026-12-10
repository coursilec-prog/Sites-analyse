import type { Lead } from '@e3d/core';
import { describe, expect, it } from 'vitest';
import { NBSP } from '../src/format';
import { type DeliveredLead, renderBusinessEmail, renderProspectEmail, validateLead, VALUATION_MENTION } from '../src/index';
import { makeLead, ORIGIN } from './fixtures';

/** Estimation vendeur fictive : appartement de 40 m², secteur et ventes de démonstration. */
function valuationLead(): Lead {
  return makeLead({
    formVersion: 'immobilier@2.0.0',
    trade: 'immobilier',
    project: {
      postcode: '69003',
      department: '69',
      inServiceArea: true,
      inputs: { type: 'appartement', surface: 40, adresse: '1 rue Fictive, 69003 Lyon' },
      summary: [
        { label: 'Quel type de bien ?', value: 'Appartement' },
        { label: 'Surface habitable', value: '40 m²' },
      ],
    },
    estimate: {
      currency: 'EUR',
      lowTTC: 163000,
      centralTTC: 191000,
      highTTC: 216000,
      lines: [],
      notices: ['Estimation indicative et non contractuelle, calculée à partir des ventes passées du secteur.'],
      valuation: {
        propertyType: 'appartement',
        surface: 40,
        sector: 'Lyon 3e Arrondissement (69003)',
        sales: 2454,
        period: { from: '2024-01-01', to: '2025-12-31' },
        perSqm: { low: 4090, central: 4780, high: 5390 },
        confidence: 'elevee',
        adjustments: [
          { label: 'Surface de 40 m²', effect: 0.052 },
          { label: 'Étiquette énergie F', effect: -0.09 },
        ],
      },
    },
  });
}

function delivered(lead: Lead): DeliveredLead {
  return {
    ...lead,
    receipt: { reference: 'EST-261210-K7QX4M', receivedAt: '2026-12-10T14:32:05.000Z', ipHash: 'ab'.repeat(32), ipHashMethod: 'test', recomputed: true },
  };
}

const company = { name: 'Agence Fictive', phone: '01 99 00 12 34' };

describe('immobilier : lead de valeur', () => {
  it('valide la base de la fourchette et la rend telle quelle', () => {
    const lead = valuationLead();
    const result = validateLead(lead);
    expect(result.ok && result.value).toEqual(lead);
  });

  it('refuse une base de fourchette mal formée, sans jamais citer la valeur', () => {
    const failure = (patch: Record<string, unknown>): string => {
      const lead = valuationLead() as unknown as { estimate: { valuation: Record<string, unknown> } };
      Object.assign(lead.estimate.valuation, patch);
      const result = validateLead(lead);
      return result.ok ? 'ok' : `${result.path}:${result.rule}`;
    };
    expect(failure({ confidence: 'certaine' })).toBe('lead.estimate.valuation.confidence:enum');
    expect(failure({ propertyType: 'chateau' })).toBe('lead.estimate.valuation.propertyType:enum');
    expect(failure({ sales: 12.5 })).toBe('lead.estimate.valuation.sales:integer');
    expect(failure({ period: { from: '01/01/2024', to: '2025-12-31' } })).toBe('lead.estimate.valuation.period.from:format');
    expect(failure({ adjustments: [{ label: 'Vue', effect: -2 }] })).toBe('lead.estimate.valuation.adjustments.effect:range');
    expect(failure({ sector: '' })).toBe('lead.estimate.valuation.sector:too-short');
  });

  it("ne transmet que les champs connus de la base de fourchette", () => {
    const lead = valuationLead() as unknown as { estimate: { valuation: Record<string, unknown> } };
    lead.estimate.valuation['adresseDesVentes'] = '2 rue Fictive';
    const result = validateLead(lead);
    expect(result.ok && result.value.estimate?.valuation).not.toHaveProperty('adresseDesVentes');
  });

  it("email à l'agence : valeur sans TVA, ventes comparables, ajustements", () => {
    const email = renderBusinessEmail({ lead: delivered(valuationLead()), company, secondary: [], serverNotes: [], attachmentIncluded: true });
    expect(email.text).toContain(`Fourchette de valeur${NBSP}: 163${NBSP}000${NBSP}€ à 216${NBSP}000${NBSP}€`);
    expect(email.text).toContain(`Prix au m²${NBSP}: 4${NBSP}780${NBSP}€/m² (de 4${NBSP}090${NBSP}€ à 5${NBSP}390${NBSP}€)`);
    expect(email.text).toContain(`Ventes comparables${NBSP}: 2${NBSP}454 ventes DVF du 01/01/2024 au 31/12/2025`);
    expect(email.text).toContain(`Indice de confiance${NBSP}: élevé`);
    expect(email.text).toContain(`Étiquette énergie F${NBSP}: −9${NBSP}%`);
    expect(email.text).toContain(`Surface de 40 m²${NBSP}: +5,2${NBSP}%`);
    expect(email.text).not.toMatch(/TTC|TVA/);
    const withoutValue = renderBusinessEmail({
      lead: delivered({ ...valuationLead(), estimate: null }),
      company,
      secondary: [],
      serverNotes: [],
      attachmentIncluded: true,
    });
    expect(withoutValue.text).toContain(`Aucune valeur n’a été affichée au visiteur${NBSP}: voir les avertissements plus bas.`);
  });

  it('confirmation au vendeur : fourchette de valeur et mention adaptée, sans devis ni TVA', () => {
    // Content as the Function builds it: closed answers, recomputed range, link to the configured host.
    const lead = valuationLead();
    const content = { summary: lead.project.summary, estimate: lead.estimate, estimatorUrl: `${ORIGIN}/` };
    const email = renderProspectEmail({ reference: 'EST-261210-K7QX4M', trade: 'immobilier', company, content });
    expect(email.text).toContain(`Fourchette de valeur${NBSP}: 163${NBSP}000${NBSP}€ à 216${NBSP}000${NBSP}€`);
    expect(email.text).toContain(VALUATION_MENTION);
    expect(email.text).not.toMatch(/TTC|devis|gratuit/i);
    // La mention reste quand aucune valeur n'a été affichée.
    const visit = renderProspectEmail({
      reference: 'EST-261210-K7QX4M',
      trade: 'immobilier',
      company,
      content: { summary: lead.project.summary, estimate: null, estimatorUrl: null },
    });
    expect(visit.text).toContain(VALUATION_MENTION);
  });
});
