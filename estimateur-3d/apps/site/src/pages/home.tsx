import { CallToAction, CtaBand, DemoEmbed, Section } from '../components';
import { priceHT } from '../content/offer';
import type { PageSpec, SiteContext } from '../page';
import { demoScript } from './shared';

const HBR_URL = 'https://hbr.org/2011/03/the-short-life-of-online-sales-leads';

export function homePage(ctx: SiteContext): PageSpec {
  const { config, ready } = ctx;
  const featured = ready.find((trade) => trade.id === config.demos.home) ?? ready[0];
  const others = ready.filter((trade) => trade !== featured);
  const brand = config.brand.name;

  const main = (
    <>
      <section class="hero" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">Un estimateur de prix en 3D aux couleurs de votre entreprise, sur votre site</h1>
          <p class="hero__lead">
            Vos visiteurs configurent leur projet, le voient en 3D et obtiennent une fourchette de prix TTC calculée avec votre grille.
            Vous recevez une demande détaillée. Paiement unique, hébergement sur votre propre compte.
          </p>
          <CallToAction ctx={ctx} />
          <ul class="facts">
            <li>
              <strong>{priceHT(config)}</strong>, en une fois
            </li>
            <li>Aucun abonnement</li>
            <li>Démo utilisable sans inscription</li>
          </ul>
        </div>
        {featured ? (
          <div class="wrap hero__demo">
            <DemoEmbed ctx={ctx} trade={featured} title={`Démo en direct : estimateur ${featured.label}`} />
            {others.length > 0 ? (
              <p class="demo-switch">
                Autres démos :{' '}
                {others.map((trade, index) => (
                  <>
                    {index > 0 ? ', ' : ''}
                    <a href={trade.path}>{trade.label}</a>
                  </>
                ))}
                .
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <Section id="benefices" title="Ce que l’estimateur change pour vous">
        <div class="cards cards--3">
          <article class="card">
            <h3>Une réponse chiffrée, à toute heure</h3>
            <p>
              Le soir ou le week-end, le visiteur obtient tout de suite une fourchette de prix TTC pour son projet, au lieu d’un
              formulaire qui attend votre rappel.
            </p>
            <p>
              Sa demande vous arrive aussitôt par email, avec un lien pour l’appeler. Rappeler vite compte : selon une étude publiée
              dans la{' '}
              <a href={HBR_URL} rel="noopener">
                Harvard Business Review en mars 2011
              </a>{' '}
              sur des entreprises américaines, celles qui tentaient de joindre un prospect dans l’heure avaient près de 7 fois plus de
              chances de qualifier la demande que celles qui attendaient une heure de plus.
            </p>
          </article>
          <article class="card">
            <h3>Une demande déjà qualifiée</h3>
            <p>
              Dimensions, options, code postal, délai du projet, fourchette affichée et score de priorité expliqué : vous savez qui
              rappeler en premier et quoi préparer pour la visite.
            </p>
          </article>
          <article class="card">
            <h3>Une demande pour vous seul</h3>
            <p>
              La demande part de votre site et n’arrive que chez vous. Elle n’est ni partagée avec d’autres entreprises ni revendue,
              et vous restez responsable de ses données.
            </p>
          </article>
        </div>
      </Section>

      <Section id="etapes" title="Comment ça marche, en quatre étapes" tone="alt">
        <ol class="steps">
          <li>
            <h3>Votre démo</h3>
            <p>
              Vous demandez une démo pour votre métier. Nous la préparons à vos couleurs, à une adresse privée et non indexée,
              marquée « maquette non contractuelle ».
            </p>
          </li>
          <li>
            <h3>Commande et calibrage</h3>
            <p>
              Vous acceptez la proposition écrite et nous envoyez votre grille et trois de vos devis réels, sans les données de vos
              clients. Nous réglons la grille pour que l’estimation de chacun de ces devis s’en écarte de 15 % au plus.
            </p>
          </li>
          <li>
            <h3>Installation chez vous</h3>
            <p>
              Vous créez votre compte Cloudflare et nous y invitez. Nous installons l’outil sur un sous-domaine de votre site,
              branchons l’envoi des demandes et l’intégrons à vos pages.
            </p>
          </li>
          <li>
            <h3>Remise</h3>
            <p>
              Trois demandes fictives sont testées avec vous de bout en bout. Vous recevez la fiche de remise, notre accès est retiré,
              puis un rapport d’usage et un audit de votre site arrivent sept jours après la livraison.
            </p>
          </li>
        </ol>
        <p>
          <a href="/methode/">Le fonctionnement en détail</a>
        </p>
      </Section>

      <Section id="metiers" title="Les démos par métier" lead="Chaque démo est un vrai estimateur, avec ses questions, sa 3D et ses règles de TVA et d’urbanisme.">
        <ul class="cards cards--trades">
          {ready.map((trade) => {
            const poster = ctx.posters.get(trade.id);
            return (
              <li class="card card--trade">
                {poster ? <img src={poster.href} width={poster.width} height={poster.height} alt="" loading="lazy" /> : null}
                <h3>
                  <a href={trade.path}>Estimateur {trade.label}</a>
                </h3>
                <p>{trade.content?.teaser}</p>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="prix" title={`${priceHT(config)}, payés une fois`} tone="alt">
        <div class="split">
          <ul class="checks">
            <li>Un estimateur pour votre métier, à vos couleurs, avec votre grille de prix calibrée</li>
            <li>Installation sur un sous-domaine de votre site et intégration à vos pages</li>
            <li>Demandes envoyées par email, mentions et textes de consentement intégrés</li>
            <li>Hébergement sur votre compte Cloudflare, gratuit aujourd’hui selon les conditions de Cloudflare</li>
            <li>Paiement par virement, sur facture ; pas d’abonnement</li>
          </ul>
          <p>
            <a class="btn btn--ghost" href="/tarif/">
              Le tarif en détail
            </a>
          </p>
        </div>
      </Section>

      <CtaBand
        ctx={ctx}
        title="Voyez l’estimateur avec vos couleurs"
        text={`Dites-nous votre métier et votre site : nous vous envoyons par email le lien d’une démo ${brand} préparée pour vous.`}
      />
    </>
  );

  return {
    path: '/',
    title: `${brand} : estimateur de prix en 3D pour votre site d’artisan`,
    description: `Vos visiteurs configurent leur projet en 3D et voient une fourchette de prix TTC calculée avec votre grille. ${priceHT(config)} en une fois, hébergé sur votre compte.`,
    index: true,
    crumbs: [],
    jsonLd: [],
    main,
    scripts: featured ? [demoScript(featured)] : [],
  };
}
