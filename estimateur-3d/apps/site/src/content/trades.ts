/**
 * Hand-written part of each trade page. Everything else on the page (questions, price structure,
 * example request, mentions, VAT rules) is read from the template and the demonstration client,
 * so that no two pages say the same thing.
 *
 * Rules: say only what the demonstration does (check it in `configs/templates/<métier>.json`),
 * never a number of requests, a turnover or a delay; a VAT or planning rule is always « à
 * confirmer ». A trade without an entry here is not published (`resolveTrades`).
 */
import type { TradeId } from '@e3d/core';

export interface FaqItem {
  question: string;
  /** Paragraphs of the answer. */
  answer: string[];
}

export interface TradeContent {
  /** `<title>` of the page, brand excluded. */
  metaTitle: string;
  metaDescription: string;
  h1: string;
  /** Opening paragraphs, specific to the trade. */
  intro: string[];
  /** What to try in the demonstration. */
  tryIt: string;
  /** One line on the home page and in the list of trades. */
  teaser: string;
  faq: FaqItem[];
}

export const TRADE_CONTENT: Partial<Record<TradeId, TradeContent>> = {
  pergola: {
    metaTitle: 'Estimateur de prix de pergola en 3D pour votre site',
    metaDescription:
      'Vos visiteurs composent leur pergola en 3D (type, dimensions, gamme, couleur, fermetures) et voient une fourchette TTC. Démo en ligne, 945 € HT en une fois.',
    h1: 'Un estimateur de pergola en 3D, sur votre site',
    intro: [
      'Bioclimatique en aluminium, toit fixe, toile rétractable ou bois ; adossée à la maison ou autoportée : le visiteur choisit son modèle, règle largeur, avancée et hauteur, puis la gamme, la couleur RAL, les côtés fermés et les options. La scène 3D suit chacun de ses choix.',
      'À la fin du parcours, il obtient une fourchette de prix TTC calculée avec votre grille, la formalité d’urbanisme probable et le taux de TVA retenu. Vous recevez sa demande avec toute la configuration : vous rappelez quelqu’un qui a déjà défini son projet.',
    ],
    tryIt:
      'Essayez de passer en toile rétractable, d’élargir la pergola à 6 m ou de fermer deux côtés avec des stores zip : la 3D et le prix changent à chaque réglage.',
    teaser: 'Type, dimensions, gamme, couleur, fermetures et options, avec la formalité d’urbanisme probable.',
    faq: [
      {
        question: 'Quel taux de TVA l’estimateur applique-t-il à une pergola ?',
        answer: [
          'Celui que donnent les règles de la configuration. Dans la démo : 10 % pour une pergola non close, assimilée à une avancée de toit, quand le logement est achevé depuis plus de 2 ans ; 20 % sinon, et 20 % quand des fermetures vitrées closent l’espace.',
          'Le visiteur voit le taux retenu et sa raison ; le taux définitif reste celui de votre devis. Ces règles sont à confirmer avec votre comptable avant la mise en ligne.',
        ],
      },
      {
        question: 'Le visiteur sait-il s’il doit déposer une déclaration préalable ?',
        answer: [
          'L’estimateur indique la formalité probable d’après l’emprise au sol calculée et la zone du terrain, par exemple une déclaration préalable entre 5 et 20 m². L’indication est toujours suivie de la mention « à confirmer auprès de votre mairie (PLU) ».',
        ],
      },
      {
        question: 'Les options sans prix dans ma grille sont-elles affichées ?',
        answer: [
          'Un poste que vous ne chiffrez pas apparaît « sur devis » dans le détail, sans montant inventé. Le visiteur sait ainsi ce qui reste à préciser avec vous.',
        ],
      },
    ],
  },

  carport: {
    metaTitle: 'Estimateur de prix de carport en 3D pour votre site',
    metaDescription:
      'Nombre de véhicules, matériau, toit polycarbonate, bac acier ou solaire, implantation, options : vos visiteurs configurent leur carport en 3D et voient une fourchette TTC.',
    h1: 'Un estimateur de carport en 3D, sur votre site',
    intro: [
      'Le visiteur part du besoin : un, deux ou trois véhicules, ou un camping-car. Il choisit l’aluminium, le bois ou l’acier, un toit en polycarbonate, en bac acier ou en panneaux solaires, et place son carport : autoporté, adossé à la maison ou entre deux murs.',
      'Avec un toit solaire, le parcours pose deux questions de plus, sur la consommation d’électricité et le véhicule électrique. Vous recevez une demande qui dit déjà quel carport, pour quels véhicules, avec quelles options, et à quelle échéance.',
    ],
    tryIt:
      'Essayez de passer de deux véhicules à un camping-car, puis de choisir un toit en panneaux solaires : la scène, les questions et le prix s’adaptent.',
    teaser: 'Véhicules, matériau, toit (dont solaire), implantation et options, avec la taxe d’aménagement signalée.',
    faq: [
      {
        question: 'Comment la TVA d’un carport est-elle traitée ?',
        answer: [
          'La configuration distingue le carport autoporté (20 %), le carport adossé ou entre deux murs, assimilé à une avancée de toit (10 % si le logement a plus de 2 ans, 20 % sinon), et le toit solaire, qui suit les règles du photovoltaïque.',
          'Ces règles sont des assimilations, à valider avec votre comptable avant la mise en ligne ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'La taxe d’aménagement est-elle comptée dans le prix ?',
        answer: [
          'Non. Le visiteur est prévenu qu’un carport crée une aire de stationnement et peut être soumis à la taxe d’aménagement, à vérifier auprès de sa mairie. Ce n’est jamais ajouté au prix de vos travaux.',
        ],
      },
      {
        question: 'Une borne de recharge peut-elle faire partie du projet ?',
        answer: [
          'Oui, c’est l’une des options du parcours, avec les parois latérales, l’éclairage LED, la gouttière, le rangement et la version sans poteau central. Chaque option suit votre grille ; une option que vous ne chiffrez pas apparaît « sur devis ».',
        ],
      },
    ],
  },

  veranda: {
    metaTitle: 'Estimateur de prix de véranda en 3D pour votre site',
    metaDescription:
      'Création, remplacement ou rénovation du toit : vos visiteurs configurent leur véranda en 3D (forme, structure, toit, vitrage, confort) et voient une fourchette TTC.',
    h1: 'Un estimateur de véranda en 3D, sur votre site',
    intro: [
      'Création, remplacement ou rénovation du toit ; pièce à vivre, jardin d’hiver ou cuisine ; forme rectangulaire, en L ou à pan coupé. Le visiteur règle ensuite la structure, le toit, les ouvertures, le vitrage et le confort, et voit sa véranda prendre forme en 3D.',
      'La surface créée et la surface habitable actuelle servent à indiquer la formalité d’urbanisme probable, le taux de TVA et une estimation de la taxe d’aménagement, présentée à part du prix des travaux. Vous recevez un projet complet, prêt pour la visite technique.',
    ],
    tryIt:
      'Essayez une véranda en L avec un toit mixte verre et toit plein, puis ajoutez des vantaux à galandage : la 3D, la surface et la fourchette se recalculent.',
    teaser: 'Projet, forme, structure, toit, vitrage et confort, avec TVA selon la surface créée et taxe d’aménagement estimée.',
    faq: [
      {
        question: 'Pourquoi la TVA d’une véranda change-t-elle selon la surface ?',
        answer: [
          'Selon la doctrine fiscale reprise dans la configuration, une véranda qui crée au plus 9 m² et augmente la surface de 10 % au plus peut relever du taux de 10 % pour un logement de plus de 2 ans ; au-delà, c’est 20 %. L’estimateur fait le calcul avec les réponses du visiteur et lui explique le taux retenu.',
          'Ces règles restent à confirmer avec votre comptable, et le taux définitif est celui de votre devis.',
        ],
      },
      {
        question: 'La taxe d’aménagement est-elle incluse dans l’estimation ?',
        answer: [
          'Non : elle est estimée à part, avec ses hypothèses (surface, valeur forfaitaire, taux par défaut), et présentée comme un montant payé à l’administration, à confirmer auprès de la mairie.',
        ],
      },
      {
        question: 'Le dossier d’urbanisme peut-il apparaître dans le prix ?',
        answer: [
          'Oui : quand une formalité est probable, la démo ajoute une ligne « Dossier de déclaration préalable » (ou de permis de construire). Son montant vient de votre grille, comme les autres postes.',
        ],
      },
    ],
  },

  cloture: {
    metaTitle: 'Estimateur de prix de clôture et portail en 3D pour votre site',
    metaDescription:
      'Portail, clôture ou les deux : style, ouverture, matériau, longueur, motorisation et accessoires. Vos visiteurs voient le projet en 3D et une fourchette TTC.',
    h1: 'Un estimateur de clôture et de portail en 3D, sur votre site',
    intro: [
      'Le visiteur indique s’il veut un portail, une clôture ou les deux. Pour le portail : style, ouverture battante, coulissante ou autoportante, largeur, matériau et gamme. Pour la clôture : grillage rigide, lames d’aluminium, bois, composite ou muret et grille, hauteur, longueur et nature du terrain.',
      'Motorisation, distance jusqu’à l’alimentation électrique, visiophone, digicode, portillon et piliers complètent le projet. Vous recevez une demande chiffrable : longueur, terrain, piliers existants ou à créer, tout y est.',
    ],
    tryIt:
      'Essayez un portail coulissant motorisé avec un visiophone, puis allongez la clôture à 60 m sur un terrain en pente : la scène et le prix suivent.',
    teaser: 'Portail et clôture, longueur et terrain, motorisation et accessoires, avec la TVA selon l’âge du logement.',
    faq: [
      {
        question: 'Un portail motorisé est-il au même taux de TVA que la clôture ?',
        answer: [
          'Dans la configuration de la démo, la clôture, la pose du portail et la motorisation posée avec le portail suivent la même règle : 10 % si le logement est achevé depuis plus de 2 ans, 20 % sinon. Le taux est à confirmer avec votre comptable ; le taux définitif est celui de votre devis.',
        ],
      },
      {
        question: 'Une très grande longueur de clôture pose-t-elle problème ?',
        answer: [
          'Non pour le prix, calculé sur la longueur saisie, jusqu’à 200 m dans la démo. Au-delà de 30 m, la 3D montre une portion représentative de la clôture, et le texte qui la décrit le précise.',
        ],
      },
      {
        question: 'Le visiteur est-il prévenu des règles d’urbanisme ?',
        answer: [
          'Oui : l’estimateur rappelle qu’une déclaration préalable peut être exigée par le PLU, en secteur protégé ou sur délibération de la commune, et que la hauteur est souvent limitée. Il renvoie toujours vers la mairie.',
        ],
      },
    ],
  },
};
