// banned-claims: ignore-file
import { describe, expect, it } from 'vitest';
import {
  CREDIT_WARNING,
  FORBIDDEN_WORDING_RULES,
  FRANCE_RENOV_BANNER_TEXT,
  ForbiddenWordingError,
  NBSP,
  PDF_TITLE,
  aidsMention,
  assertNoForbiddenWording,
  estimationMention,
  findForbiddenWording,
} from '../src/index';

const rejected: [string, string][] = [
  ['zero-euro', 'Votre pompe à chaleur à 0 € grâce aux aides'],
  ['zero-euro', `Reste à payer${NBSP}: 0${NBSP}€`],
  ['zero-euro', 'Une isolation pour zéro euro'],
  ['zero-reste-a-charge', 'Offre reste à charge zéro'],
  ['zero-reste-a-charge', 'Travaux sans reste à charge'],
  ['aides-gratuites', 'Grâce aux aides, votre installation est gratuite'],
  ['aides-gratuites', 'Isolation gratuite pour tous'],
  ['aide-acquise', 'Prime garantie pour votre projet'],
  ['etat-finance', `L'État finance jusqu'à 70${NBSP}% de vos travaux`],
  ['etat-finance', 'L’État finance vos travaux'],
  ['etat-finance', 'Travaux financés à 100 %'],
  ['conformite-promise', 'Outil conforme RGAA'],
  ['conformite-promise', 'Formulaire 100 % conforme au RGPD'],
  ['devis-titre', 'Devis'],
  ['devis-titre', '# Devis n° 2026-001'],
  ['devis-valide', 'DEVIS VALIDÉ'],
  ['credit-facilite', 'Crédit facile, accord immédiat'],
  ['aucun-demarchage', 'Aucun démarchage'],
  ['livraison-garantie', 'Livraison garantie 48h'],
  ['paiement-securise', 'Paiement sécurisé'],
  ['prix-ferme', 'Prix garanti sans surprise'],
  ['caution-officielle', "Entreprise agréée par l'État"],
];

const accepted = [
  estimationMention('Atelier Test'),
  FRANCE_RENOV_BANNER_TEXT,
  CREDIT_WARNING,
  aidsMention('2026-12-01'),
  PDF_TITLE,
  `Estimation${NBSP}: entre 10${NBSP}000${NBSP}€ et 12${NBSP}500${NBSP}€ TTC`,
  `Acompte de 30${NBSP}%, soit 1${NBSP}200,50${NBSP}€`,
  'Demandez un devis détaillé après la visite technique.',
  'Hébergement sur le plan gratuit de Cloudflare.',
  'Estimateur 3D Premium',
];

describe('assertNoForbiddenWording', () => {
  it.each(rejected)('rejects %s: %s', (ruleId, text) => {
    expect(findForbiddenWording(text).map((match) => match.id)).toContain(ruleId);
    expect(() => assertNoForbiddenWording(text)).toThrow(ForbiddenWordingError);
  });

  it.each(accepted)('accepts: %s', (text) => {
    expect(findForbiddenWording(text)).toEqual([]);
    expect(() => assertNoForbiddenWording(text)).not.toThrow();
  });

  it('forbids the word "devis" in the PDF title only', () => {
    expect(() => assertNoForbiddenWording('Votre devis pergola', { context: 'pdf-title' })).toThrow(ForbiddenWordingError);
    expect(() => assertNoForbiddenWording('Votre devis pergola sera établi après la visite.')).not.toThrow();
    expect(() => assertNoForbiddenWording(PDF_TITLE, { context: 'pdf-title' })).not.toThrow();
  });

  it('reports every match with its reason and its source', () => {
    try {
      assertNoForbiddenWording('Paiement sécurisé. Livraison garantie 48h.');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenWordingError);
      const matches = (error as ForbiddenWordingError).matches;
      expect(matches.map((match) => match.id)).toEqual(['livraison-garantie', 'paiement-securise']);
      expect(matches.every((match) => match.source === 'audit' && match.reason.length > 0)).toBe(true);
    }
  });

  it('covers the five claims found on the former sites', () => {
    const audit = FORBIDDEN_WORDING_RULES.filter((rule) => rule.source === 'audit').map((rule) => rule.id);
    expect(audit.sort()).toEqual(['aucun-demarchage', 'devis-valide', 'etat-finance', 'livraison-garantie', 'paiement-securise']);
  });
});
