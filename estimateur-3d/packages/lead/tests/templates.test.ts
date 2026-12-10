import { describe, expect, it } from 'vitest';
import { NBSP } from '../src/format';
import {
  buildSubject,
  defang,
  type DeliveredLead,
  escapeHtml,
  formatDateTime,
  formatEuro,
  INDICATIVE_MENTION,
  normalizePhone,
  renderBusinessEmail,
  renderProspectEmail,
  telHref,
  whatsappHref,
} from '../src/index';
import { makeLead, ORIGIN, PERSON } from './fixtures';

function delivered(overrides: Parameters<typeof makeLead>[0] = {}): DeliveredLead {
  return {
    ...makeLead(overrides),
    receipt: {
      reference: 'EST-261210-K7QX4M',
      receivedAt: '2026-12-10T14:32:05.000Z',
      ipHash: 'ab'.repeat(32),
      ipHashMethod: 'test',
      recomputed: true,
    },
  };
}

const company = { name: 'Pergolas Fictives & Fils', phone: '01 99 00 12 34' };

function business(lead: DeliveredLead = delivered()) {
  return renderBusinessEmail({ lead, company, secondary: [], serverNotes: [], attachmentIncluded: true });
}

describe('formatting', () => {
  it('writes amounts and dates the French way, with no-break spaces', () => {
    expect(formatEuro(945)).toBe(`945${NBSP}€`);
    expect(formatEuro(12350.4)).toBe(`12${NBSP}350${NBSP}€`);
    expect(formatEuro(1234567)).toBe(`1${NBSP}234${NBSP}567${NBSP}€`);
    expect(formatDateTime('2026-12-10T14:32:05.000Z')).toBe(`10/12/2026 à 15${NBSP}h${NBSP}32 (heure de Paris)`);
    expect(formatDateTime('2026-07-01T08:05:00.000Z')).toBe(`01/07/2026 à 10${NBSP}h${NBSP}05 (heure de Paris)`);
    expect(formatDateTime('pas une date')).toBe('pas une date');
  });

  it('escapes the five HTML characters', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  it('builds tel: and WhatsApp links from digits only', () => {
    expect(normalizePhone('06 39 98 01 23')).toBe('+33639980123');
    expect(normalizePhone('06.39.98.01.23')).toBe('+33639980123');
    expect(normalizePhone('+33 (0)6 39 98 01 23')).toBe('+33639980123');
    expect(normalizePhone('0033 6 39 98 01 23')).toBe('+33639980123');
    expect(normalizePhone('+32 470 12 34 56')).toBe('+32470123456');
    expect(normalizePhone('12 34 56')).toBeNull();
    expect(telHref('06 39 98 01 23')).toBe('tel:+33639980123');
    expect(telHref('12 34 56')).toBe('tel:123456');
    expect(telHref('abc')).toBeNull();
    expect(whatsappHref('06 39 98 01 23')).toBe('https://wa.me/33639980123');
    expect(whatsappHref('06 39 98 01 23', 'Bonjour & merci')).toBe('https://wa.me/33639980123?text=Bonjour%20%26%20merci');
    // A French landline is not a WhatsApp account.
    expect(whatsappHref('01 99 00 12 34')).toBeNull();
  });
});

describe('email to the business', () => {
  it('has a clear subject without personal data', () => {
    expect(buildSubject(delivered())).toBe('Nouvelle demande · pergola · priorité haute · EST-261210-K7QX4M');
    expect(buildSubject(delivered({ trade: 'salle-de-bain', score: { value: 20, priority: 'faible', reasons: [] } }))).toBe(
      'Nouvelle demande · salle de bain · priorité faible · EST-261210-K7QX4M',
    );
    expect(buildSubject(delivered())).not.toContain(PERSON.firstName);
  });

  it('opens with priority and score, then the contact, as « Champ : valeur »', () => {
    const { text } = business();
    const lines = text.split('\n');
    expect(lines[0]).toBe('PRIORITÉ HAUTE · SCORE 82/100');
    expect(lines[1]).toBe('Nouvelle demande · pergola');
    expect(text.indexOf('CONTACT')).toBeLessThan(text.indexOf('PROJET'));
    for (const line of [
      `Référence${NBSP}: EST-261210-K7QX4M`,
      `Appeler Camille${NBSP}: tel:+33639980123`,
      `Écrire sur WhatsApp${NBSP}: https://wa.me/33639980123?text=`,
      `Prénom${NBSP}: Camille`,
      `Nom${NBSP}: Personnefictive`,
      `E-mail${NBSP}: ${PERSON.email}`,
      `Message${NBSP}: ${PERSON.message}`,
      `Fourchette${NBSP}: 12${NBSP}350${NBSP}€ à 14${NBSP}950${NBSP}€ TTC`,
      `Prix central${NBSP}: 13${NBSP}000${NBSP}€ TTC`,
      `- Pose${NBSP}: 3${NBSP}200${NBSP}€ TTC (TVA 10${NBSP}%)`,
      `Code postal${NBSP}: 69003`,
      `Type de pergola${NBSP}: Bioclimatique à lames orientables`,
      `Dans votre zone d’intervention${NBSP}: oui`,
      '- Téléphone renseigné',
      '- Grille de prix non calibrée sur vos devis.',
      `Campagne (UTM)${NBSP}: utm_source=google, utm_campaign=pergola-lyon`,
      `Pièce jointe${NBSP}: lead.json`,
    ]) {
      expect(text).toContain(line);
    }
  });

  it('lists the consents with their timestamp, exact text, form version and IP hash', () => {
    const { text, html } = business();
    expect(text).toContain(`accordé le 10/12/2026 à 15${NBSP}h${NBSP}31 (heure de Paris) · 2026-12-10T14:31:38.000Z`);
    expect(text).toContain(`«${NBSP}J’accepte d’être recontacté au sujet de ma demande.${NBSP}»`);
    expect(text).toContain('Formulaire pergola@1.2.0');
    expect(text).toContain(`Appel téléphonique${NBSP}:`);
    expect(text).toContain('ab'.repeat(32));
    expect(html).toContain('2026-12-10T14:31:38.000Z');

    const refused = delivered();
    refused.consents.phone = { granted: false, text: 'Appel', version: 'v1', at: '2026-12-10T14:31:39.000Z' };
    expect(business(refused).text).toContain('non accordé le 10/12/2026');
  });

  it('puts the quick-callback links in the HTML', () => {
    const { html } = business();
    expect(html).toContain('href="tel:+33639980123"');
    expect(html).toContain('href="https://wa.me/33639980123?text=');
    expect(html).toContain(`href="mailto:${PERSON.email}?subject=`);
    expect(html).toContain('Priorité haute · score 82/100');
    expect(html.indexOf('Priorité haute')).toBeLessThan(html.indexOf('Contact'));
  });

  it('says when the price is hidden and when the project is out of the service area', () => {
    const lead = delivered({ estimate: null });
    lead.project.inServiceArea = false;
    const { text } = business(lead);
    expect(text).toContain('aucun montant n’a été affiché au visiteur');
    expect(text).toContain(`Dans votre zone d’intervention${NBSP}: non`);
    expect(text).not.toContain('Fourchette');
  });

  it('omits empty sections', () => {
    const lead = delivered({ warnings: [], score: { value: 40, priority: 'normal', reasons: [] } });
    const { text, html } = business(lead);
    expect(text).not.toContain('AVERTISSEMENTS DU NAVIGATEUR');
    expect(text).not.toContain('NOTES DU SERVEUR');
    expect(text).not.toContain('POURQUOI CE SCORE');
    expect(text).not.toContain('TRANSMISSION');
    expect(html).not.toContain('Avertissements du navigateur');
  });
});

describe('confirmation to the prospect', () => {
  const lead = delivered();
  const email = renderProspectEmail({ lead, company, estimatorUrl: `${ORIGIN}/#s=abc123` });

  it('summarises the request with the indicative mention and no promise', () => {
    expect(email.subject).toBe('Votre demande d’estimation · Pergolas Fictives & Fils');
    expect(email.text).toContain('Bonjour Camille,');
    expect(email.text).toContain('a bien été transmise à Pergolas Fictives & Fils');
    expect(email.text).toContain(`Référence${NBSP}: EST-261210-K7QX4M`);
    expect(email.text).toContain(`Dimensions${NBSP}: 4 m × 3,5 m`);
    expect(email.text).toContain(`Fourchette affichée${NBSP}: 12${NBSP}350${NBSP}€ à 14${NBSP}950${NBSP}€ TTC`);
    expect(email.text).toContain('Cette estimation est indicative et non contractuelle.');
    expect(email.text).toContain(INDICATIVE_MENTION);
    expect(email.html).toContain('indicative et non contractuelle');
    expect(email.html).toContain(`href="${ORIGIN}/#s=abc123"`);
    for (const promise of [/rappel/i, /sous \d+/i, /24\s?h/i, /garanti/i, /devis gratuit/i, /nous vous (re)?contact/i]) {
      expect(email.text).not.toMatch(promise);
    }
  });

  it('keeps internal data out: score, warnings, message, consents, IP hash', () => {
    for (const internal of ['score', 'Score', 'Grille de prix', PERSON.message, lead.receipt.ipHash ?? '', 'Téléphone renseigné', PERSON.phone]) {
      expect(email.text).not.toContain(internal);
      expect(email.html).not.toContain(internal);
    }
  });

  it('keeps the indicative mention even when no price was shown, and removes links typed by the visitor', () => {
    const hidden = delivered({ estimate: null, identity: { firstName: 'Camille https://phishing.example/x' } });
    hidden.project.summary = [{ label: 'Note', value: 'voir www.phishing.example maintenant' }];
    const result = renderProspectEmail({ lead: hidden, company, estimatorUrl: null });
    expect(result.text).toContain('indicative et non contractuelle');
    expect(result.text).not.toContain('phishing.example');
    expect(result.text).toContain('Bonjour Camille [lien retiré],');
    expect(result.html).not.toContain('<a ');
    expect(defang('texte sans lien')).toBe('texte sans lien');
  });
});
