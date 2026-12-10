import { Breadcrumbs, CallToAction, CtaBand, FaqList, listing, Section } from '../components';
import {
  deliveryTime,
  generalFaq,
  priceHT,
  redesignCredit,
  redesignDelay,
  updatesPrice,
  vatAmount,
} from '../content/offer';
import type { PageSpec, SiteContext } from '../page';
import { faqJsonLd, serviceJsonLd } from '../seo';
import { euros, percent } from '../text';
import { commonMentionIds, pageTitle } from './shared';

export function tarifPage(ctx: SiteContext): PageSpec {
  const { config } = ctx;
  const vat = vatAmount(config);
  const total = config.offer.priceHT + vat;
  const cgv = ctx.legal.find((doc) => doc.id === 'cgv');
  const withOffers = ctx.ready
    .filter((trade) => ctx.samples.get(trade.id)?.template.outputs.includes('offers'))
    .map((trade) => trade.label);

  const main = (
    <>
      <Breadcrumbs crumbs={[{ name: 'Tarif', path: '/tarif/' }]} />
      <section class="hero" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">Tarif : {priceHT(config)}, payés une fois</h1>
          <p class="hero__lead">
            Un seul prix pour un estimateur installé chez vous. Pas d’abonnement, pas de commission sur vos demandes. Voici ce qu’il
            comprend, ce qu’il ne comprend pas, et ce que la TVA change selon votre situation.
          </p>
          <CallToAction ctx={ctx} />
        </div>
      </section>

      <Section id="compris" title="Ce qui est compris" tone="alt">
        <ul class="checks">
          <li>Un estimateur pour un métier, aux couleurs de votre entreprise, avec la scène 3D de votre produit</li>
          <li>Votre grille de prix, calibrée sur trois de vos devis réels : l’estimation de chacun s’en écarte de 15 % au plus</li>
          <li>
            La fourchette TTC et son détail, la comparaison de trois gammes, le PDF « Estimation budgétaire » et un mode présentation
            pour vos rendez-vous
          </li>
          <li>
            L’envoi des demandes par email structuré, avec une protection contre les envois automatisés ; en option, un webhook ou une
            feuille Google Sheets
          </li>
          <li>Un kit légal : mentions de l’outil, textes de consentement, notice d’information et brouillons de documents</li>
          <li>L’installation sur un sous-domaine de votre site et l’intégration à vos pages</li>
          <li>Une fiche de remise, puis un rapport d’usage et un audit de votre site sept jours après la livraison</li>
        </ul>
        {withOffers.length > 0 && withOffers.length < ctx.ready.length ? (
          <p class="muted">
            La comparaison de gammes dépend du métier. Parmi les démos en ligne, elle est proposée pour {listing(withOffers)}.
          </p>
        ) : null}
      </Section>

      <Section id="non-compris" title="Ce qui n’est pas compris">
        <ul class="crosses">
          <li>La maintenance et les mises à jour de la grille, des barèmes ou des textes après la livraison</li>
          <li>Une intégration sur mesure à un logiciel de gestion de la relation client (CRM)</li>
          <li>L’hébergement, qui relève de votre compte Cloudflare (voir ci-dessous)</li>
          <li>Toute validation juridique : les documents du kit légal sont des brouillons à faire relire</li>
        </ul>
        <p>
          Ces prestations sont facturées à part : <strong>{updatesPrice(config)}</strong>.
        </p>
      </Section>

      <Section id="hebergement" title="Hébergement : sur votre compte, gratuit aujourd’hui" tone="alt">
        <p>
          L’outil est installé sur votre propre compte Cloudflare, sur l’offre gratuite. Vous créez ce compte à votre nom, vous en
          êtes titulaire et vous acceptez vous-même les conditions de Cloudflare, ainsi que celles du service d’envoi d’emails (Brevo
          ou Resend) dont vous créez aussi le compte.
        </p>
        <p>
          Nous n’hébergeons pas l’outil et ne prenons aucun engagement de disponibilité ni de volume. Cloudflare peut modifier ou
          arrêter son offre gratuite : le déplacement de l’outil ou le passage à une offre payante serait alors à votre charge, dans
          le cadre d’une prestation séparée.
        </p>
      </Section>

      <Section id="tva" title="TVA : autoliquidée par votre entreprise">
        <p>
          Le vendeur est établi hors de France. La facture est émise sans TVA : vous payez {euros(config.offer.priceHT)} au vendeur,
          et c’est votre entreprise qui déclare la TVA française de {percent(config.offer.vatRate)} sur cette prestation, soit{' '}
          {euros(vat)} : c’est l’autoliquidation.
        </p>
        <div class="table-wrap">
          <table class="table">
            <caption>Coût selon votre régime de TVA</caption>
            <thead>
              <tr>
                <th scope="col">Votre situation</th>
                <th scope="col">TVA autoliquidée ({euros(vat)})</th>
                <th scope="col">Coût pour vous</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Vous récupérez la TVA</th>
                <td>Déclarée et déduite sur la même déclaration</td>
                <td>{euros(config.offer.priceHT)}</td>
              </tr>
              <tr>
                <th scope="row">Vous êtes en franchise en base de TVA</th>
                <td>À déclarer et à payer, sans pouvoir la déduire</td>
                <td>{euros(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          En franchise en base, vous devez aussi demander un numéro de TVA intracommunautaire à votre service des impôts des
          entreprises. <strong>Ces règles sont à confirmer avec votre comptable avant la commande.</strong> Référence : BOFiP,
          BOI-TVA-DECLA-10-10-20, § 140.
        </p>
      </Section>

      <Section id="paiement" title="Paiement et délais" tone="alt">
        <ul>
          <li>Paiement par virement bancaire, sur facture. Aucun paiement par carte n’est proposé.</li>
          <li>La commande se fait par l’acceptation écrite de la proposition, qui renvoie aux conditions générales de vente.</li>
          <li>Délai de livraison : {deliveryTime(config)}.</li>
        </ul>
      </Section>

      <Section id="licence" title="Licence et propriété">
        <ul>
          <li>
            Vous recevez une licence d’utilisation non exclusive et non cessible, limitée à l’activité de votre entreprise et au
            domaine ou sous-domaine nommé.
          </li>
          <li>Seul l’outil prêt à l’emploi est livré, sans son code source. Le moteur reste notre propriété.</li>
          <li>Vos contenus (prix, textes, photos, marque) restent les vôtres.</li>
          <li>Revente, redistribution, sous-licence ou réutilisation pour une autre entreprise ou un autre domaine sont exclues.</li>
        </ul>
      </Section>

      <Section id="refonte" title="Crédit sur une refonte de votre site" tone="alt">
        <p>
          Si vous nous confiez ensuite la refonte de votre site {redesignDelay(config)}, 50 % du prix de l’estimateur, soit{' '}
          {euros(redesignCredit(config))} HT, sont déduits du prix de cette refonte.
        </p>
      </Section>

      <Section id="documents" title="Les documents qui font foi">
        <p>
          Les <a href={cgv?.path ?? '/cgv/'}>conditions générales de vente</a> et la proposition écrite que vous acceptez font foi.
          Cette page les résume ; en cas de différence, ce sont elles qui s’appliquent.
        </p>
      </Section>

      <CtaBand ctx={ctx} title="Jugez sur pièce" text="Essayez une démo, puis demandez la vôtre, préparée pour votre métier et à vos couleurs." />
    </>
  );

  return {
    path: '/tarif/',
    title: pageTitle(`Tarif : ${priceHT(config)} en une fois`, config.brand.name),
    description:
      'Ce qui est compris et ce qui ne l’est pas, l’hébergement sur votre compte Cloudflare, la TVA autoliquidée, la licence et le paiement par virement sur facture.',
    index: true,
    crumbs: [{ name: 'Tarif', path: '/tarif/' }],
    jsonLd: [serviceJsonLd(ctx)],
    main,
    scripts: [],
  };
}

export function methodePage(ctx: SiteContext): PageSpec {
  const { config } = ctx;
  const reference = ctx.samples.get(ctx.config.demos.home) ?? ctx.samples.values().next().value;
  const range = reference?.estimate.range;
  const common = commonMentionIds(ctx);
  const quoted = reference ? reference.mentions.filter((mention) => common.has(mention.id)) : [];
  const main = (
    <>
      <Breadcrumbs crumbs={[{ name: 'Fonctionnement', path: '/methode/' }]} />
      <section class="hero" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">Fonctionnement : de la démo à la remise</h1>
          <p class="hero__lead">
            Comment l’estimateur calcule, ce qu’il affiche à vos visiteurs, où il est hébergé et qui est responsable des données.
          </p>
        </div>
      </section>

      <Section id="visiteur" title="Le parcours de votre visiteur" tone="alt">
        <ol class="steps steps--compact">
          <li>
            <h3>Il décrit son projet</h3>
            <p>Quelques étapes nommées, des cartes à choisir et des curseurs, sans inscription. La scène 3D suit chaque réponse.</p>
          </li>
          <li>
            <h3>Il voit une fourchette</h3>
            <p>
              Une fourchette TTC avec son détail, le taux de TVA retenu et la formalité d’urbanisme probable, toujours présentés comme
              une estimation indicative.
            </p>
          </li>
          <li>
            <h3>Il envoie sa demande</h3>
            <p>Ses coordonnées partent seulement s’il coche lui-même la case d’accord, après une notice d’information claire.</p>
          </li>
          <li>
            <h3>Vous la recevez</h3>
            <p>
              Par email, avec la configuration complète, la fourchette affichée et un score de priorité dont chaque point est
              expliqué (délai du projet, coordonnées fournies, zone desservie, taille du projet…).
            </p>
          </li>
        </ol>
      </Section>

      <Section id="calibrage" title="Le calibrage sur trois de vos devis">
        <p>
          Vous nous transmettez votre grille de prix et trois de vos devis réels, après en avoir retiré les données de vos clients.
          Nous réglons la grille pour que l’estimation produite pour chacun de ces trois devis s’écarte d’au plus 15 % de son
          montant.
        </p>
        <p>
          Ce résultat est constaté à la livraison, sur ces trois devis seulement : il ne vaut pas engagement sur d’autres projets.
          C’est pour cela que l’estimateur affiche une fourchette indicative : seul votre devis fixe le prix.
        </p>
        {range ? (
          <p>
            Dans les démos, la fourchette va de {percent(Math.abs(range.lowPct))} en dessous à {percent(range.highPct)} au-dessus du
            total calculé ; pour votre estimateur, cet écart se règle. Un poste que votre grille ne chiffre pas s’affiche « sur
            devis » : l’estimateur n’invente aucun prix.
          </p>
        ) : null}
      </Section>

      <Section id="mentions" title="Des mentions intégrées et datées" tone="alt">
        <ul>
          <li>Sous chaque prix, la mention d’estimation indicative et non contractuelle, verrouillée.</li>
          <li>Les formalités d’urbanisme sont indiquées comme probables, avec renvoi vers la mairie.</li>
          <li>Chaque règle de TVA, chaque barème et chaque aide affichée porte sa source et sa date.</li>
          <li>Pour les métiers de la rénovation énergétique, le bandeau France Rénov’ est verrouillé et aucune aide n’est présentée comme acquise.</li>
        </ul>
        {quoted.length > 0 ? (
          <>
            <p>Le texte exact de ces mentions, dans chaque démo :</p>
            <ul>
              {quoted.map((mention) => (
                <li>« {mention.text} »</li>
              ))}
            </ul>
          </>
        ) : null}
        <p class="muted">
          Les textes du kit légal sont des brouillons, à faire relire par un professionnel du droit : ils ne constituent pas un avis
          juridique.
        </p>
      </Section>

      <Section id="donnees" title="Données personnelles">
        <ul>
          <li>Vous êtes responsable du traitement des demandes reçues par votre estimateur.</li>
          <li>Nous n’intervenons comme sous-traitant que pendant nos périodes d’accès à votre compte, encadrées par une clause écrite.</li>
          <li>Nous ne lisons aucune demande réelle : les essais se font avec des données fictives. Les demandes ne sont jamais revendues.</li>
          <li>
            Le code de l’estimateur ne dépose aucun cookie et n’utilise pas le stockage du navigateur. La protection anti-robots de
            Cloudflare (Turnstile) n’est chargée qu’à l’étape des coordonnées.
          </li>
        </ul>
      </Section>

      <Section id="hebergement" title="Hébergement et intégration" tone="alt">
        <p>
          L’outil est installé sur votre compte Cloudflare et publié sur un sous-domaine de votre nom de domaine. Il s’affiche dans vos
          pages grâce à un court script qui ajoute un cadre ajusté à son contenu (sur Wix, le cadre garde la hauteur fixée dans
          l’éditeur). L’intégration est vérifiée sur votre site pendant l’installation ; à défaut, un bouton vers le sous-domaine
          suffit. <a href="/faq/">Compatibilité avec WordPress, Wix, Shopify ou Webflow</a>.
        </p>
        <p>
          L’hébergement est gratuit aujourd’hui, selon les conditions de Cloudflare, sans engagement de disponibilité de notre part.{' '}
          <a href="/tarif/#hebergement">Les conditions en détail</a>.
        </p>
      </Section>

      <Section id="accessibilite" title="Accessibilité">
        <p>
          L’estimateur se parcourt au clavier, ses textes ont des alternatives et vos couleurs sont ajustées par calcul quand elles ne
          donnent pas un contraste suffisant (niveau AA des WCAG 2.1 visé). Aucun audit externe n’a été réalisé.
        </p>
      </Section>

      <Section id="apres" title="Après la livraison" tone="alt">
        <p>
          Toute intervention ultérieure (grille, barème, texte, correction) est une nouvelle prestation, facturée à part (
          {updatesPrice(config)}), avec une invitation temporaire sur votre compte. Les barèmes et mentions étant datés, vous savez
          quand les faire revoir.
        </p>
      </Section>

      <CtaBand ctx={ctx} title="Voir l’estimateur pour votre métier" text="Demandez une démo : elle est préparée pour votre métier, à vos couleurs." />
    </>
  );
  return {
    path: '/methode/',
    title: pageTitle('Fonctionnement : calibrage, mentions, données, hébergement', config.brand.name),
    description:
      'Comment l’estimateur est calibré sur trois de vos devis, quelles mentions il affiche, qui est responsable des données et où il est hébergé.',
    index: true,
    crumbs: [{ name: 'Fonctionnement', path: '/methode/' }],
    jsonLd: [],
    main,
    scripts: [],
  };
}

export function faqPage(ctx: SiteContext): PageSpec {
  const items = generalFaq(ctx.config, ctx.ready);
  const main = (
    <>
      <Breadcrumbs crumbs={[{ name: 'Questions fréquentes', path: '/faq/' }]} />
      <section class="hero" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">Questions fréquentes</h1>
          <p class="hero__lead">
            Estimation ou devis, coût total, hébergement, demandes reçues, compatibilité avec votre site : les réponses courtes, avec
            leurs limites.
          </p>
        </div>
      </section>
      <section class="section" aria-label="Réponses">
        <div class="wrap wrap--narrow">
          <FaqList items={items} headingLevel={2} />
        </div>
      </section>
      <CtaBand
        ctx={ctx}
        title="Une autre question ?"
        text={
          <>
            Écrivez-nous à <a href={`mailto:${ctx.config.contactEmail}`}>{ctx.config.contactEmail}</a>, ou demandez directement une
            démo.
          </>
        }
      />
    </>
  );
  return {
    path: '/faq/',
    title: pageTitle('Questions fréquentes', ctx.config.brand.name),
    description:
      'Estimation ou devis, coût total, hébergement, TVA, demandes reçues, compatibilité avec votre site : les réponses aux questions des artisans.',
    index: true,
    crumbs: [{ name: 'Questions fréquentes', path: '/faq/' }],
    jsonLd: [faqJsonLd(items)],
    main,
    scripts: [],
  };
}
