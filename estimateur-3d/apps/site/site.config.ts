/**
 * Configuration of the sales site: the ONE file to edit for the brand, the domain, the contact
 * address, the identity of the publisher, the values of the offer that are not decided yet, the
 * public address of each demonstration and the list of trades.
 *
 * `todo('…')` marks a value that is not decided: it shows as « [À COMPLÉTER : …] » in a draft build
 * and makes the production build fail (`pnpm --filter @e3d/site build:production`).
 * A `.example` domain or address is provisional too.
 */
import { defineSiteConfig, todo } from './src/config';

export default defineSiteConfig({
  brand: {
    name: 'Estimateur 3D',
    /** Not chosen yet (trade mark search not done): the production build fails while true. */
    provisional: true,
  },

  /** Host name of the site, without scheme. Provisional while it ends with `.example`. */
  domain: 'www.estimateur-3d.example',
  /** Address shown on the site and in the legal pages. Provisional while it ends with `.example`. */
  contactEmail: 'contact@estimateur-3d.example',

  /** Identity of the publisher, shown in the legal pages. */
  publisher: {
    name: todo("nom et prénom de l'éditeur, tels qu'inscrits au registre"),
    registration: todo("nom exact du registre et numéro d'identification de l'éditeur"),
    registrationDate: todo("date d'immatriculation de l'éditeur"),
    address: todo("adresse professionnelle complète de l'éditeur"),
    vat: todo("régime de TVA de l'éditeur et mention à afficher"),
    publicationDirector: todo('nom du directeur de la publication'),
    host: todo("raison sociale, adresse et téléphone de l'hébergeur du site"),
  },

  offer: {
    priceHT: 945,
    /** French VAT, self-assessed by the client (reverse charge). */
    vatRate: 0.2,
    /** Updates after delivery: paid on request. `null`: price not set, the site says « sur devis ». */
    updates: { priceHT: null, per: null },
    /** Delivery time once the order and the client's documents are received. `null`: not promised. */
    deliveryTime: null,
    /** Credit on a redesign of the client's website: 50 % of the price, within this many days. `null`: not set. */
    redesignCreditDays: null,
  },

  /** Booking page for « Réserver 20 min » (Cal.com). `null`: the secondary call to action is hidden. */
  booking: { url: null },

  /**
   * Destination of the contact form (a Pages Function on the account of the publisher, for example
   * `/api/contact`). `null`: not deployed yet; the production build fails.
   */
  contactForm: { endpoint: null },

  legal: {
    /** Date (AAAA-MM-JJ) of the review of the legal pages by a lawyer. `null`: drafts. */
    reviewedAt: null,
    /** Values of the « [À COMPLÉTER : …] » fields of the legal drafts that this file does not fill, by label. */
    fields: {},
  },

  demos: {
    /** Public address of each demonstration (its own Pages project). `null`: not online yet. */
    urls: {
      'demo-pergola': null,
      'demo-carport': null,
      'demo-veranda': null,
      'demo-cloture': null,
      'demo-terrasse': null,
      'demo-piscine': null,
      'demo-extension': null,
      'demo-toiture': null,
      'demo-menuiseries': null,
      'demo-cuisine': null,
      'demo-salle-de-bain': null,
      'demo-pac': null,
      'demo-climatisation': null,
      'demo-photovoltaique': null,
      'demo-immobilier': null,
    },
    /** Trade whose demonstration is shown on the home page. */
    home: 'pergola',
    /** A trade without a demonstration: `preparing` (page « démo en préparation », not indexed) or `hidden`. */
    unavailable: 'hidden',
  },

  /** Every trade of the product, in display order. `demo`: demonstration client in `configs/clients`, or null. */
  trades: [
    { id: 'pergola', demo: 'demo-pergola' },
    { id: 'carport', demo: 'demo-carport' },
    { id: 'veranda', demo: 'demo-veranda' },
    { id: 'cloture', demo: 'demo-cloture' },
    { id: 'terrasse', demo: 'demo-terrasse' },
    { id: 'piscine', demo: 'demo-piscine' },
    { id: 'extension', demo: 'demo-extension' },
    { id: 'toiture', demo: 'demo-toiture' },
    { id: 'menuiseries', demo: 'demo-menuiseries' },
    { id: 'cuisine', demo: 'demo-cuisine' },
    { id: 'salle-de-bain', demo: 'demo-salle-de-bain' },
    { id: 'pac', demo: 'demo-pac' },
    { id: 'climatisation', demo: 'demo-climatisation' },
    { id: 'photovoltaique', demo: 'demo-photovoltaique' },
    { id: 'immobilier', demo: 'demo-immobilier' },
  ],
});
