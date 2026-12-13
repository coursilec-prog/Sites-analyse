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
      'Véhicules, matériau, toit polycarbonate, bac acier ou solaire, implantation, options : vos visiteurs configurent leur carport en 3D et voient une fourchette TTC.',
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

  terrasse: {
    metaTitle: 'Estimateur de prix de terrasse en 3D pour votre site',
    metaDescription:
      'Terrasse, gazon et allée : vos visiteurs choisissent forme, dimensions, revêtement et support, voient l’aménagement en 3D et une fourchette TTC.',
    h1: 'Un estimateur de terrasse et d’aménagement extérieur en 3D, sur votre site',
    intro: [
      'Une terrasse, du gazon, une allée, ou tout à la fois : le visiteur coche ce qu’il veut aménager, et le parcours ne pose que les questions utiles. Pour la terrasse, il règle la forme et les dimensions, puis choisit le revêtement, du pin traité à la pierre naturelle, la gamme, le support et la hauteur. La scène 3D dessine la terrasse, la pelouse et l’allée devant la maison.',
      'Il obtient une fourchette TTC détaillée par poste, la comparaison des trois gammes et la formalité d’urbanisme probable, qui dépend de la hauteur de la terrasse. Vous recevez la surface, le support existant et les options retenues : de quoi préparer la visite.',
    ],
    tryIt:
      'Essayez une terrasse en L en pierre naturelle, surélevée avec un garde-corps, puis ajoutez une allée en pavés : la 3D, la formalité d’urbanisme et la fourchette suivent.',
    teaser: 'Terrasse, gazon et allée : forme, revêtement, support et options, avec comparaison des gammes et formalité probable.',
    faq: [
      {
        question: 'Quel taux de TVA l’estimateur retient-il pour une terrasse ?',
        answer: [
          'Dans la configuration de la démo, 20 % par défaut pour la terrasse et l’allée : un taux réduit éventuel reste à confirmer par votre entreprise. Le gazon et l’arrosage, au titre des espaces verts, restent à 20 %.',
          'Ces règles sont à confirmer avec votre comptable avant la mise en ligne ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Une terrasse surélevée change-t-elle la formalité affichée ?',
        answer: [
          'Oui. Une terrasse de plain-pied, à 60 cm au plus du sol, ne demande en principe aucune formalité, sauf en secteur protégé. Surélevée, elle crée de l’emprise au sol : l’estimateur indique alors la formalité probable selon sa surface, par exemple une déclaration préalable entre 5 et 20 m². L’indication est toujours suivie de « à confirmer auprès de votre mairie (PLU) ».',
        ],
      },
      {
        question: 'Et si le visiteur veut aussi une clôture ou un portail ?',
        answer: [
          'Il peut le cocher parmi ses projets : l’estimateur le prévient que la clôture et le portail ne sont pas compris dans cette fourchette et que votre entreprise les chiffre à part. Si vous les posez, l’estimateur de clôture et de portail existe séparément.',
        ],
      },
    ],
  },

  piscine: {
    metaTitle: 'Estimateur de prix de piscine et de spa en 3D pour votre site',
    metaDescription:
      'Piscine neuve, rénovation ou spa : vos visiteurs choisissent bassin, forme, revêtement, sécurité et plage, voient le projet en 3D et une fourchette TTC.',
    h1: 'Un estimateur de piscine et de spa en 3D, sur votre site',
    intro: [
      'Nouvelle piscine, rénovation ou spa seul : le parcours s’adapte au projet. Pour un bassin neuf, le visiteur choisit une coque, du béton, un kit en blocs ou une mini-piscine, puis la forme, les dimensions, le fond, le revêtement, le terrain, le dispositif de sécurité, les équipements et la plage. La scène 3D montre le bassin, ses margelles, sa plage et sa sécurité.',
      'Il voit une fourchette TTC détaillée, la formalité d’urbanisme probable selon la surface du bassin et une estimation de la taxe d’aménagement, à part du prix des travaux. Vous recevez un projet chiffrable : dimensions, terrain, accès au chantier et équipements souhaités.',
    ],
    tryIt:
      'Essayez un bassin béton à escalier roman de 10 m sur 5, avec un volet immergé et une plage en lames composites : la 3D, la fourchette et la taxe d’aménagement estimée suivent.',
    teaser: 'Piscine neuve, rénovation ou spa : bassin, revêtement, sécurité et plage, avec formalité probable et taxe d’aménagement estimée.',
    faq: [
      {
        question: 'Le dispositif de sécurité fait-il partie du parcours ?',
        answer: [
          'Oui. Pour une piscine neuve, le visiteur choisit l’un des dispositifs normalisés : alarme, barrière, volet immergé, couverture ou abri. L’estimateur rappelle qu’une piscine enterrée non close doit en avoir au moins un, et chaque dispositif suit votre grille.',
        ],
      },
      {
        question: 'Quel taux de TVA pour une piscine ou un spa ?',
        answer: [
          'La configuration de la démo applique le taux normal de 20 %, sans taux réduit pour une piscine ou un spa, et l’explique au visiteur. Règle à confirmer avec votre comptable avant la mise en ligne ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Que voit le visiteur en plus du prix des travaux ?',
        answer: [
          'La taxe d’aménagement estimée, avec ses hypothèses, présentée comme un montant payé à l’administration et à confirmer auprès de la mairie. Selon votre configuration, un repère de coût de fonctionnement annuel et un calendrier type du chantier, eux aussi hors fourchette.',
        ],
      },
    ],
  },

  extension: {
    metaTitle: 'Estimateur de prix d’extension de maison en 3D pour votre site',
    metaDescription:
      'Extension, surélévation, garage, pièce vitrée ou maison à ossature bois : vos visiteurs voient le volume en 3D, une fourchette TTC et la formalité probable.',
    h1: 'Un estimateur d’extension et de surélévation en 3D, sur votre site',
    intro: [
      'Extension de plain-pied, surélévation, garage accolé, pièce vitrée ou maison à ossature bois complète : le visiteur décrit son projet, la surface créée et celle de sa maison, la technique, la toiture, la finition et les baies. La scène 3D accole le nouveau volume à la maison, à l’échelle.',
      'Avec la surface créée et la surface habitable actuelle, l’estimateur indique le taux de TVA, la formalité probable, déclaration préalable ou permis de construire, et une estimation de la taxe d’aménagement, à part du prix des travaux. Le visiteur dit aussi s’il souhaite un architecte et, s’il le veut, son budget : vous savez où en est son projet.',
    ],
    tryIt:
      'Essayez une surélévation de 40 m² avec un toit à deux pans, puis une pièce vitrée de 15 m² : la 3D, la TVA et la formalité changent avec le projet.',
    teaser: 'Extension, surélévation, garage ou ossature bois : surfaces, technique, toiture et baies, avec TVA selon la surface et formalité probable.',
    faq: [
      {
        question: 'Pourquoi le taux de TVA d’une extension dépend-il de la surface créée ?',
        answer: [
          'Dans la configuration de la démo, un agrandissement de plus de 10 % de la surface de plancher, un garage ou une construction neuve relèvent de 20 % ; un agrandissement plus modeste peut relever de 10 % dans un logement de plus de 2 ans. Les honoraires et études restent à 20 %. L’estimateur fait le calcul et explique le taux retenu.',
          'Ces règles sont à confirmer avec votre comptable ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Le visiteur sait-il s’il lui faut un permis de construire ?',
        answer: [
          'L’estimateur indique la formalité probable d’après la surface créée et la zone du terrain, avec le seuil qui s’applique, et cite sa source. Il rappelle aussi que l’architecte est obligatoire au-delà de 150 m² de surface totale, et compte alors ses honoraires. Ces seuils sont toujours suivis de « à confirmer auprès de votre mairie (PLU) ».',
        ],
      },
      {
        question: 'L’ouverture d’un mur porteur est-elle prise en compte ?',
        answer: [
          'Oui : pour relier l’extension à une pièce existante, le visiteur indique s’il faut ouvrir un mur porteur, et combien de baies vitrées il veut, en grande largeur ou non. Chaque poste suit votre grille ; un poste que vous ne chiffrez pas apparaît « sur devis ».',
        ],
      },
    ],
  },

  toiture: {
    metaTitle: 'Estimateur de prix de toiture en 3D pour votre site de couvreur',
    metaDescription:
      'Réparation, réfection, isolation, charpente : vos visiteurs décrivent leur toit, voient la couverture en 3D, une fourchette TTC et les aides datées.',
    h1: 'Un estimateur de toiture et de couverture en 3D, sur votre site',
    intro: [
      'Réparation, réfection de la couverture, isolation par l’extérieur, charpente ou nettoyage : le visiteur choisit ses travaux et la forme de son toit. Il donne la surface au sol de sa maison et la pente, ou directement la surface du toit, puis la couverture, la gamme, les fenêtres de toit, les lucarnes, les cheminées, l’isolation et la zinguerie. En 3D, une ouverture dans le pan montre les couches de la toiture.',
      'La surface de toit est calculée sous les yeux du visiteur, la fourchette TTC compare trois gammes, et chaque taux de TVA est justifié. Quand il isole, les aides possibles s’affichent avec leur source et la date de leur barème, sous réserve d’éligibilité ; une aide dont le barème a expiré n’est plus affichée.',
    ],
    tryIt:
      'Essayez une réfection en ardoise sur un toit à quatre pans, ajoutez deux fenêtres de toit et une isolation sous rampants : la 3D, la surface et la fourchette suivent.',
    teaser: 'Travaux, forme et surface du toit, couverture, isolation et zinguerie, avec comparaison des gammes et aides datées.',
    faq: [
      {
        question: 'Comment l’estimateur connaît-il la surface du toit ?',
        answer: [
          'Le visiteur choisit. Soit il indique la surface au sol de sa maison et la pente, et l’estimateur calcule la surface de toit, débords compris, en lui montrant le calcul ; soit il saisit directement la surface du toit. La longueur de zinguerie est estimée depuis le périmètre du toit.',
        ],
      },
      {
        question: 'Les aides à l’isolation de la toiture sont-elles affichées ?',
        answer: [
          'Quand le projet comprend une isolation, l’estimateur présente les aides prévues par la configuration, chacune sourcée et datée, avec ses conditions et sous réserve d’éligibilité. Un prêt comme l’éco-PTZ est présenté comme un prêt, jamais déduit du prix. Une aide dont le barème n’est plus en vigueur est retirée de l’affichage.',
          'Les montants dépendent du barème en vigueur le jour de la visite : aucun ne figure sur cette page.',
        ],
      },
      {
        question: 'Le visiteur est-il prévenu pour l’amiante ?',
        answer: [
          'Oui. S’il indique une couverture en fibrociment posée avant 1997, l’estimateur rappelle qu’un repérage amiante avant travaux est en principe obligatoire et que son coût n’est pas compris. S’il ne sait pas, il est prévenu que vous le vérifierez lors de la visite.',
        ],
      },
    ],
  },

  menuiseries: {
    metaTitle: 'Estimateur de prix de fenêtres et menuiseries en 3D pour votre site',
    metaDescription:
      'Fenêtres, portes-fenêtres, baies, porte d’entrée, volets : vos visiteurs composent leur projet sur une façade en 3D et voient une fourchette TTC.',
    h1: 'Un estimateur de fenêtres, portes et volets en 3D, sur votre site',
    intro: [
      'Fenêtres, portes-fenêtres, baies vitrées coulissantes, porte d’entrée ou volets roulants seuls : le visiteur coche ses produits, puis donne pour chacun la quantité, un format standard ou ses cotes, et l’ouverture. Il choisit ensuite le matériau, la teinte, le vitrage, les volets et le type de pose. La façade en 3D se met à jour à chaque réponse.',
      'La fourchette TTC est détaillée par produit, avec le taux de TVA retenu et sa condition. Les aides et l’éco-prêt à taux zéro s’affichent avec leur source et leurs conditions, sans jamais être présentés comme acquis. Vous recevez des quantités, des formats et le type de pose : la base de votre rendez-vous de métrage.',
    ],
    tryIt:
      'Essayez six fenêtres en aluminium gris anthracite avec des volets roulants électriques, puis ajoutez une baie vitrée coulissante : la façade et la fourchette se mettent à jour.',
    teaser: 'Fenêtres, portes-fenêtres, baies, porte d’entrée et volets : formats, matériau, vitrage et pose, avec TVA et aides datées.',
    faq: [
      {
        question: 'Quel taux de TVA pour des fenêtres fournies et posées ?',
        answer: [
          'Dans la configuration de la démo : 5,5 % pour des menuiseries isolantes dans un logement de plus de 2 ans, si les produits respectent les seuils réglementaires, 10 % sinon, et 20 % dans un logement plus récent. Le visiteur voit le taux retenu et sa condition.',
          'Taux à confirmer par votre comptable avant la mise en ligne ; seul votre devis fixe le taux définitif.',
        ],
      },
      {
        question: 'Pourquoi le parcours demande-t-il parfois les revenus du foyer ?',
        answer: [
          'Seulement quand le visiteur remplace des fenêtres à simple vitrage, pour situer la prime CEE. La tranche de revenu est facultative et n’entre jamais dans le lien de partage. Chaque aide affichée porte sa source et la date de son barème et reste soumise à l’éligibilité du foyer ; passé la fin d’un barème, l’aide disparaît du résultat.',
        ],
      },
      {
        question: 'Les économies de chauffage sont-elles chiffrées ?',
        answer: [
          'Non. L’estimateur dit au visiteur qu’elles dépendent du climat de sa commune et des performances de ses fenêtres actuelles, et qu’elles ne peuvent pas être chiffrées de façon fiable en ligne. Aucune économie n’est promise.',
        ],
      },
    ],
  },

  cuisine: {
    metaTitle: 'Estimateur de prix de cuisine sur mesure en 3D pour votre site',
    metaDescription:
      'Implantation, longueur des murs, meubles, façades, plan de travail, électroménager : vos visiteurs voient leur cuisine en 3D et une fourchette TTC.',
    h1: 'Un estimateur de cuisine sur mesure en 3D, sur votre site',
    intro: [
      'Linéaire, en L, en U, deux murs face à face, avec îlot ou péninsule : le visiteur choisit l’implantation et donne la longueur de chaque mur. Il règle les meubles hauts, les colonnes et l’îlot, puis les façades, leur couleur et le plan de travail. La cuisine apparaît en 3D avec ses meubles bas et hauts, ses colonnes et son électroménager.',
      'L’estimateur répartit les caissons en largeurs standard, chiffre l’électroménager et les travaux autour de la cuisine, de la dépose au revêtement de sol, et applique à chaque poste son taux de TVA. Le visiteur peut indiquer son budget, que vous retrouvez dans la demande avant le rendez-vous en showroom.',
    ],
    tryIt:
      'Essayez une cuisine en U avec des façades laquées vert sapin et un plan de travail en quartz, puis passez à une implantation linéaire avec îlot : la 3D et la fourchette suivent.',
    teaser: 'Implantation, murs, meubles, façades, plan de travail et électroménager, avec la TVA poste par poste.',
    faq: [
      {
        question: 'Pourquoi l’électroménager n’a-t-il pas le même taux de TVA ?',
        answer: [
          'Dans la configuration de la démo, les meubles incorporés, le plan de travail, la crédence, la pose et les travaux relèvent de 10 % dans un logement de plus de 2 ans, si l’entreprise fournit et pose l’ensemble ; l’électroménager, même encastré, reste à 20 %. Le visiteur est prévenu qu’une partie posée par lui-même reste à 20 %.',
          'Ces règles sont à confirmer avec votre comptable ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Comment l’estimateur compte-t-il les meubles ?',
        answer: [
          'Il répartit les caissons en largeurs standard, de 30 à 120 cm, sur la longueur de chaque mur, et le dit au visiteur : le plan définitif se dessine avec vous en showroom. Le détail donne le nombre de meubles bas, de meubles hauts et de colonnes.',
        ],
      },
      {
        question: 'Le visiteur peut-il garder son électroménager ?',
        answer: [
          'Oui : avec « Je garde le mien », l’électroménager sort de la fourchette. Sinon, il choisit une gamme, essentielle, confort ou premium, chiffrée selon votre grille.',
        ],
      },
    ],
  },

  'salle-de-bain': {
    metaTitle: 'Estimateur de prix de salle de bain en 3D pour votre site',
    metaDescription:
      'Rénovation, douche à la place de la baignoire, création : vos visiteurs voient leur salle de bain en 3D et une fourchette TTC, avec l’aide à l’adaptation.',
    h1: 'Un estimateur de salle de bain en 3D, sur votre site',
    intro: [
      'Rénover toute la pièce, changer les équipements, remplacer la baignoire par une douche ou créer une salle de bain : le visiteur décrit son projet, la surface et la forme de la pièce, puis la douche ou la baignoire, la vasque, les WC, les murs, le sol, la gamme et les équipements de sécurité. La salle de bain prend forme en 3D.',
      'Quand les travaux concernent une personne âgée ou en situation de handicap, le parcours pose les questions utiles à l’aide à l’adaptation du logement (MaPrimeAdapt’). Quand elle est estimée, l’aide s’affiche avec ses conditions et la date de son barème, jamais comme acquise, et l’estimateur rappelle qu’il faut attendre l’accord avant de commencer les travaux.',
    ],
    tryIt:
      'Essayez de remplacer la baignoire par une douche sécurisée pour un parent âgé, avec barres d’appui et siège rabattable : la 3D et la fourchette suivent, et les questions de l’aide apparaissent.',
    teaser: 'Rénovation, douche à la place de la baignoire ou création, équipements de sécurité, avec comparaison des gammes et aide à l’adaptation datée.',
    faq: [
      {
        question: 'Le parcours convient-il à l’adaptation d’une salle de bain pour une personne âgée ?',
        answer: [
          'Oui. Le visiteur indique pour qui sont les travaux, l’âge de la personne et, entre 60 et 69 ans, si elle a un classement GIR. Il peut choisir une douche sécurisée et des équipements comme les barres d’appui, le siège rabattable ou le sol antidérapant, dessinés dans la scène.',
          'L’aide à l’adaptation n’est estimée qu’avec un barème en vigueur, avec ses conditions ; quand le barème expire, elle n’est plus affichée.',
        ],
      },
      {
        question: 'Quel taux de TVA pour une salle de bain ?',
        answer: [
          'Dans la configuration de la démo : 10 % pour les travaux fournis et posés dans un logement de plus de 2 ans, 20 % sinon. Certains équipements conçus pour les personnes âgées ou handicapées peuvent relever de 5,5 % : l’estimateur le signale et laisse votre entreprise le confirmer selon les produits.',
          'Règles à confirmer avec votre comptable ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Le visiteur est-il rappelé sans l’avoir demandé ?',
        answer: [
          'Non. L’estimateur lui dit que l’estimation ne déclenche aucun appel et qu’il n’est rappelé que s’il le demande dans le formulaire, où l’accord pour être appelé est une case à part, à cocher lui-même.',
        ],
      },
    ],
  },

  pac: {
    metaTitle: 'Estimateur de prix de pompe à chaleur air/eau en 3D pour votre site',
    metaDescription:
      'Chauffage actuel, logement, isolation, émetteurs : vos visiteurs voient la puissance recommandée, une fourchette TTC, les aides datées et les économies estimées.',
    h1: 'Un estimateur de pompe à chaleur air/eau en 3D, sur votre site',
    intro: [
      'Le visiteur part de son chauffage actuel, fioul, gaz, électricité, bois ou charbon, puis décrit son logement, sa surface, son isolation et ses émetteurs. Il dit si la pompe à chaleur doit produire l’eau chaude et à quelle distance de la limite de propriété irait l’unité extérieure. La maison s’affiche en coupe, en 3D, avec l’unité extérieure, le module intérieur et les radiateurs.',
      'Il obtient une puissance recommandée avec ses hypothèses, une fourchette TTC détaillée, les aides possibles, datées et sourcées, et une estimation des économies sur sa facture de chauffage, hypothèses à l’appui. Le bandeau France Rénov’ est affiché et ne peut pas être retiré.',
    ],
    tryIt:
      'Essayez une maison mal isolée chauffée au fioul avec un plancher chauffant, puis passez la surface à 160 m² : la puissance recommandée, l’unité extérieure et la fourchette suivent.',
    teaser: 'Chauffage actuel, logement et émetteurs, avec puissance recommandée, aides datées et économies estimées.',
    faq: [
      {
        question: 'Comment la puissance de la pompe à chaleur est-elle estimée ?',
        answer: [
          'À partir de la surface, de l’isolation, de la zone climatique du code postal et de l’altitude, avec la formule et les sources affichées au visiteur, à plus ou moins 15 %. L’estimateur précise que la puissance est confirmée par une étude thermique lors de la visite technique.',
        ],
      },
      {
        question: 'Les aides MaPrimeRénov’ et CEE sont-elles affichées ?',
        answer: [
          'Oui, sous réserve d’éligibilité : chacune avec ses conditions, sa source et la date du barème utilisé. MaPrimeRénov’ n’est estimée que si le visiteur indique la tranche de revenu de son foyer ; une prime CEE dont le montant dépend de l’entreprise qui la verse reste « non chiffrée ». Dès qu’un barème arrive à échéance, l’estimateur masque l’aide concernée.',
        ],
      },
      {
        question: 'Les économies affichées sont-elles une promesse ?',
        answer: [
          'Non. C’est une fourchette calculée à partir de la facture déclarée par le visiteur, avec ses hypothèses affichées : performance de la pompe à chaleur, prix de l’énergie supposés constants, entretien et abonnements non compris. Le retour sur investissement est présenté de la même façon, comme un ordre de grandeur.',
        ],
      },
    ],
  },

  climatisation: {
    metaTitle: 'Estimateur de prix de climatisation en 3D pour votre site',
    metaDescription:
      'Pièces à équiper, type d’unité, emplacement, liaisons : vos visiteurs voient le plan du logement en 3D, la puissance par pièce et une fourchette TTC.',
    h1: 'Un estimateur de climatisation et de pompe à chaleur air/air en 3D, sur votre site',
    intro: [
      'Réversible ou froid seul, maison ou appartement : le visiteur ajoute les pièces à équiper avec leur surface, choisit le type d’unité intérieure, murale, console, cassette ou gainable, la gamme, l’emplacement de l’unité extérieure, la longueur des liaisons et leur finition. Le plan du logement s’affiche en 3D, chaque unité à sa place.',
      'L’estimateur calcule la puissance pièce par pièce et la taille d’unité qui en découle, distingue la TVA du matériel et celle de la pose, et prévient le visiteur sur le bruit, la copropriété et les fluides frigorigènes. La prime CEE possible s’affiche avec sa source, sans montant quand il dépend de l’entreprise qui la verse.',
    ],
    tryIt:
      'Essayez d’ajouter une troisième pièce, puis passez en unités gainables : le plan 3D, la puissance et la fourchette s’adaptent.',
    teaser: 'Pièces, unités, emplacement et liaisons, avec puissance par pièce, TVA du matériel et de la pose, et prime CEE sourcée.',
    faq: [
      {
        question: 'Pourquoi deux taux de TVA sur une climatisation ?',
        answer: [
          'Dans la configuration de la démo, le matériel reste à 20 %, comme gros équipement exclu du taux de 10 %, et la pose et la mise en service sont à 10 % dans un logement de plus de 2 ans, 20 % sinon.',
          'Pour une pompe à chaleur air/air réversible, un taux de 5,5 % est possible sous conditions : l’estimateur les énumère dans sa note de TVA, sans jamais l’appliquer par défaut, et laisse votre entreprise le confirmer selon le modèle posé. Un appareil qui rafraîchit seulement n’y ouvre pas droit.',
          'Ces règles sont à confirmer avec votre comptable ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Comment la puissance est-elle calculée ?',
        answer: [
          'Pièce par pièce, à partir de la surface et d’une hauteur sous plafond type, avec un repère de puissance par mètre cube cité au visiteur, puis arrondie à la taille d’unité supérieure. L’estimateur précise que la puissance utile se confirme lors de la visite technique.',
        ],
      },
      {
        question: 'Le visiteur est-il prévenu des démarches ?',
        answer: [
          'Oui. L’estimateur rappelle qu’en appartement l’unité extérieure demande l’accord de la copropriété, qu’une unité visible depuis la rue peut demander une déclaration préalable, à confirmer en mairie, et que la mise en service revient à une entreprise titulaire d’une attestation de capacité pour les fluides frigorigènes.',
        ],
      },
    ],
  },

  photovoltaique: {
    metaTitle: 'Estimateur de prix de panneaux solaires en 3D pour votre site',
    metaDescription:
      'Toit, orientation, consommation, batterie : vos visiteurs voient les panneaux posés en 3D, la production estimée, une fourchette TTC et les économies.',
    h1: 'Un estimateur de panneaux solaires photovoltaïques en 3D, sur votre site',
    intro: [
      'Le visiteur décrit son toit, sa forme, son orientation, son inclinaison et la surface du pan à équiper, puis sa consommation : facture d’électricité, présence en journée, appareils qui pourraient fonctionner pendant la production. Il choisit la batterie et la gamme de panneaux. Les panneaux se placent en 3D sur le pan, en rangées, avec une marge sur chaque bord.',
      'L’estimateur dimensionne l’installation et estime la production d’après le productible du département, puis la fourchette TTC et les économies, hypothèses à l’appui. Il dit clairement quand aucune aide publique n’est estimée et que le taux réduit de TVA dépend de critères précis. Le raccordement, s’il n’est pas dans votre grille, apparaît « sur devis ».',
    ],
    tryIt:
      'Essayez un toit à quatre pans orienté sud-est, agrandissez le pan à équiper, puis ajoutez une batterie : les panneaux, la production et la fourchette suivent.',
    teaser: 'Toit, orientation, consommation et batterie, avec production estimée, économies et formalité en mairie.',
    faq: [
      {
        question: 'Quel taux de TVA pour des panneaux solaires ?',
        answer: [
          'Dans la configuration de la démo, 20 %. Le taux de 5,5 % ne vaut que pour une installation de 9 kWc au plus qui remplit tous les critères de l’arrêté en vigueur : l’estimateur les détaille au visiteur et laisse votre entreprise confirmer le taux selon le matériel.',
          'Règles à confirmer avec votre comptable ; le taux définitif reste celui de votre devis.',
        ],
      },
      {
        question: 'Les économies affichées engagent-elles l’installateur ?',
        answer: [
          'Non. La production est un ordre de grandeur, calculé d’après le productible du département, l’orientation et l’inclinaison, ombrages non compris, à confirmer par une étude. Les économies en découlent, avec leurs hypothèses : part autoconsommée, prix de l’électricité supposé constant, tarif de rachat du surplus.',
        ],
      },
      {
        question: 'Une déclaration préalable est-elle signalée ?',
        answer: [
          'Oui. L’estimateur rappelle que des panneaux posés en toiture demandent une déclaration préalable en mairie, et l’accord de l’architecte des Bâtiments de France en secteur protégé. L’indication reste à confirmer auprès de la mairie.',
        ],
      },
    ],
  },

  immobilier: {
    metaTitle: 'Estimateur de prix immobilier en ligne pour le site de votre agence',
    metaDescription:
      'Vos visiteurs décrivent leur bien et voient une fourchette de prix tirée des ventes DVF de leur secteur, avec le calcul pas à pas. Démo en ligne, 945 € HT.',
    h1: 'Un estimateur de prix immobilier pour le site de votre agence',
    intro: [
      'Le propriétaire indique l’adresse ou le code postal du bien, son type, sa surface, ses pièces, son étage ou son terrain, son époque, son état, son étiquette énergie et ses atouts. Il voit une fourchette de prix tirée des ventes DVF agrégées de son secteur, un prix au m² et un indice de confiance, avec le calcul pas à pas. Une illustration schématique du bien suit ses réponses, sans prétendre reproduire son aspect réel.',
      'Sous la fourchette, une mention la présente comme indicative et produite automatiquement, ni expertise ni avis de valeur signé, et le visiteur est invité à demander une visite. Vous recevez une demande qui décrit le bien et dit où en est son projet de vente.',
    ],
    tryIt:
      'Essayez une maison avec étage et jardin, puis passez son étiquette énergie de D à G : la fourchette, le prix au m² et le calcul pas à pas se mettent à jour.',
    teaser: 'Type, surface, état, énergie et atouts du bien, avec une fourchette tirée des ventes DVF du secteur et le calcul pas à pas.',
    faq: [
      {
        question: 'D’où viennent les prix affichés ?',
        answer: [
          'Des Demandes de valeurs foncières (DGFiP), publiées en données ouvertes. Les ventes de chaque secteur sont agrégées, médiane et quartiles du prix au m², évolution d’une année sur l’autre, et jamais affichées une par une. La source, la période des ventes et la date de mise à jour sont rappelées sous le résultat.',
        ],
      },
      {
        question: 'Que se passe-t-il quand un secteur compte trop peu de ventes ?',
        answer: [
          'L’estimateur n’affiche pas de fourchette. Il explique pourquoi, secteur non couvert ou trop peu de ventes comparables, et propose une visite. De même, une caractéristique sans repère de prix publié n’est pas prise en compte, et le visiteur en est averti.',
        ],
      },
      {
        question: 'La fourchette engage-t-elle l’agence sur la valeur du bien ?',
        answer: [
          'Non. La mention verrouillée sous la fourchette la présente comme indicative et produite automatiquement, ni expertise ni avis de valeur signé. Le visiteur est invité à demander une visite, pour que votre agence estime le bien sur place.',
        ],
      },
    ],
  },
};
