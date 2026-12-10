/**
 * Wording of the offer that depends on `site.config.ts`, and the general questions. A value that
 * is not decided is never guessed: the text says how it will be set instead (« sur devis »,
 * « fixé dans la proposition »).
 */
import type { SiteConfig } from '../config';
import type { ResolvedTrade } from '../data';
import { euros } from '../text';
import type { FaqItem } from './trades';

export function priceHT(config: SiteConfig): string {
  return `${euros(config.offer.priceHT)} HT`;
}

export function vatAmount(config: SiteConfig): number {
  return Math.round(config.offer.priceHT * config.offer.vatRate * 100) / 100;
}

/** Price of the updates after delivery: the configured one, or « sur devis ». */
export function updatesPrice(config: SiteConfig): string {
  const { priceHT: price, per } = config.offer.updates;
  return price !== null && per !== null ? `${euros(price)} HT par ${per}` : 'sur devis';
}

export function deliveryTime(config: SiteConfig): string {
  return config.offer.deliveryTime ?? 'fixé dans la proposition écrite, selon votre métier et les éléments à fournir';
}

export function redesignCredit(config: SiteConfig): number {
  return Math.round(config.offer.priceHT * 50) / 100;
}

export function redesignDelay(config: SiteConfig): string {
  return config.offer.redesignCreditDays !== null
    ? `dans les ${config.offer.redesignCreditDays} jours qui suivent la livraison`
    : 'dans le délai fixé par les conditions générales de vente';
}

function readyLabels(ready: readonly ResolvedTrade[]): string {
  const labels = ready.map((trade) => trade.label);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} et ${labels[labels.length - 1]}`;
}

export function generalFaq(config: SiteConfig, ready: readonly ResolvedTrade[]): FaqItem[] {
  return [
    {
      question: 'Une estimation, est-ce un devis ?',
      answer: [
        'Non. L’estimateur affiche une fourchette indicative et non contractuelle, calculée avec votre grille à partir des réponses du visiteur. La mention est verrouillée sous le prix et reprise dans le PDF « Estimation budgétaire ».',
        'Seul votre devis, établi après votre visite technique, engage votre entreprise.',
      ],
    },
    {
      question: 'Combien coûte l’estimateur, en tout ?',
      answer: [
        `${priceHT(config)}, payés une fois, sur facture, par virement. Il n’y a pas d’abonnement. L’hébergement sur votre propre compte Cloudflare est gratuit aujourd’hui, selon les conditions de Cloudflare.`,
        `Les mises à jour après la livraison (grille, barèmes, textes) sont facturées à part : ${updatesPrice(config)}. La TVA est expliquée sur la page Tarif.`,
      ],
    },
    {
      question: 'Pourquoi l’outil est-il hébergé sur mon compte ?',
      answer: [
        'Pour que l’outil et les demandes de vos visiteurs restent chez vous : vous êtes titulaire du compte, vous acceptez vous-même les conditions de Cloudflare, et rien n’est facturé chaque mois par notre intermédiaire.',
        'Notre accès est retiré à la remise, ou après le rapport à sept jours s’il a besoin des statistiques du compte, et ce retrait vous est confirmé par écrit.',
      ],
    },
    {
      question: 'Et si Cloudflare change son offre gratuite ?',
      answer: [
        'Cloudflare peut modifier ou arrêter son offre gratuite. Il faudrait alors déplacer l’outil ou passer à une offre payante : ce serait à votre charge, dans le cadre d’une prestation séparée. Nous ne prenons aucun engagement de disponibilité sur l’hébergement.',
      ],
    },
    {
      question: 'Combien de demandes vais-je recevoir ?',
      answer: [
        'Personne ne peut vous le promettre, et nous ne le faisons pas : cela dépend des visites de votre site, de vos prix et de votre zone. L’estimateur répond aux visiteurs que vous avez déjà et vous transmet leurs demandes détaillées ; il n’en amène pas de nouveaux.',
      ],
    },
    {
      question: 'Le visiteur doit-il donner ses coordonnées pour voir le prix ?',
      answer: [
        'C’est un réglage : prix affiché avant les coordonnées, comme dans les démos, ou après, ou pas de prix du tout. Les coordonnées ne partent qu’avec l’accord du visiteur, donné par une case qu’il coche lui-même.',
      ],
    },
    {
      question: 'Qui reçoit les demandes, et qui peut les lire ?',
      answer: [
        'Les demandes partent par email vers les adresses que vous choisissez, depuis un compte d’envoi (Brevo ou Resend) créé à votre nom ; en option, vers un webhook ou une feuille Google Sheets. Vous êtes responsable du traitement de ces données.',
        'Nous ne lisons aucune demande réelle : les essais de la remise se font avec des données fictives.',
      ],
    },
    {
      question: 'Mon site est sur WordPress, Wix ou Shopify : est-ce compatible ?',
      answer: [
        'L’estimateur est installé sur un sous-domaine de votre nom de domaine, puis affiché dans vos pages par un court script qui ajoute un cadre ajusté à son contenu : bloc HTML personnalisé sur WordPress, section Custom Liquid sur Shopify, élément Code Embed sur Webflow (plan payant). Sur Wix, l’élément « HTML iFrame » garde la hauteur fixée dans l’éditeur.',
        'L’intégration est vérifiée sur votre site pendant l’installation. Si votre site ne permet pas d’ajouter de code, un bouton vers le sous-domaine suffit.',
      ],
    },
    {
      question: 'Puis-je modifier mes prix moi-même après la livraison ?',
      answer: [
        `Pas directement : une mise à jour de la grille, d’un barème ou d’un texte est une intervention facturée à part (${updatesPrice(config)}), avec une invitation temporaire sur votre compte. Les barèmes et les mentions affichés sont datés, pour savoir quand les revoir.`,
      ],
    },
    {
      question: 'Mon métier n’a pas encore de démo : que faire ?',
      answer: [
        `Les démos en ligne couvrent aujourd’hui : ${readyLabels(ready)}. Écrivez-nous en indiquant votre métier : nous vous dirons ce qui est possible pour vous.`,
      ],
    },
  ];
}
