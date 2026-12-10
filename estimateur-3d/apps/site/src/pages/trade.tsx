import { Breadcrumbs, CallToAction, CtaBand, DemoEmbed, FaqList, Section } from '../components';
import { priceHT } from '../content/offer';
import { FICTITIOUS_CONTACT, type ResolvedTrade, type TradeSample } from '../data';
import type { PageSpec, SiteContext } from '../page';
import { capitalize, euros, percent } from '../text';
import { faqJsonLd } from '../seo';
import { demoScript, pageTitle } from './shared';

function Questions({ sample }: { sample: TradeSample }) {
  return (
    <>
      <ol class="journey">
        {sample.steps.map((step) => (
          <li>
            <h3>{step.title}</h3>
            <ul>
              {step.questions.map((question) => (
                <li>
                  {question.label}
                  {question.options.length > 0 ? <span class="muted"> : {question.options.join(', ')}</span> : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p>
        Viennent ensuite les coordonnées du visiteur, envoyées seulement s’il coche lui-même la case d’accord. Certaines questions
        n’apparaissent que si elles ont un sens pour le projet décrit.
      </p>
    </>
  );
}

function PriceStructure({ sample, ctx }: { sample: TradeSample; ctx: SiteContext }) {
  const { estimate } = sample;
  return (
    <>
      <p>Pour la configuration de départ de la démo, l’estimateur calcule ces postes, chacun avec son taux de TVA :</p>
      <ul class="lines">
        {estimate.lines.map((line) => (
          <li>
            <span>{line.label}</span>
            <span class="muted">TVA {percent(line.vatRate)}</span>
          </li>
        ))}
      </ul>
      {estimate.separate.length > 0 ? (
        <p>
          À part, hors prix des travaux :{' '}
          {estimate.separate.map((item, index) => (
            <>
              {index > 0 ? ', ' : ''}
              {item.label.charAt(0).toLowerCase() + item.label.slice(1)}
            </>
          ))}
          , avec ses hypothèses de calcul.
        </p>
      ) : null}
      <p>
        La fourchette affichée va de {percent(Math.abs(estimate.range.lowPct))} en dessous à {percent(estimate.range.highPct)} au-dessus
        du total calculé, un écart que vous réglez. Un poste que votre grille ne chiffre pas s’affiche « sur devis ».
      </p>
      <p>
        La démo utilise des prix de marché par défaut. Votre estimateur utilise votre grille, calibrée sur trois de vos devis réels :
        l’estimation de chacun s’en écarte de 15 % au plus. Tout cela pour {priceHT(ctx.config)}, en une fois :{' '}
        <a href="/tarif/">voir le tarif</a>.
      </p>
    </>
  );
}

function ExampleEmail({ sample }: { sample: TradeSample }) {
  const { lead } = sample;
  const estimate = lead.estimate;
  return (
    <>
      <div class="email" role="group" aria-label="Exemple fictif d’email de demande">
        <p class="email__subject">
          <span class="email__key">Objet</span> {sample.subject}
        </p>
        <p class="email__badge">
          {sample.priorityLabel} · score {lead.score.value}/100
        </p>
        <dl class="email__rows">
          <div>
            <dt>Contact (fictif)</dt>
            <dd>
              {FICTITIOUS_CONTACT.firstName} {FICTITIOUS_CONTACT.lastName} · {FICTITIOUS_CONTACT.email} · {FICTITIOUS_CONTACT.phone}
            </dd>
          </div>
          {estimate ? (
            <div>
              <dt>Fourchette affichée</dt>
              <dd>
                {euros(estimate.lowTTC)} à {euros(estimate.highTTC)} TTC
              </dd>
            </div>
          ) : null}
          {lead.project.summary.map((row) => (
            <div>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <p class="email__key">Pourquoi ce score</p>
        <ul class="email__reasons">
          {lead.score.reasons.map((reason) => (
            <li>{reason}</li>
          ))}
        </ul>
      </div>
      <p class="muted">
        Exemple produit par la démo avec un visiteur fictif. L’email contient aussi le détail par poste, les mentions affichées au
        visiteur, la preuve de ses consentements et l’origine de la demande, et toutes les données en pièce jointe (lead.json).
      </p>
    </>
  );
}

function Mentions({ sample }: { sample: TradeSample }) {
  return (
    <div class="split split--even">
      <div>
        <h3>Mentions verrouillées</h3>
        <ul>
          {sample.mentions.map((mention) => (
            <li>{mention}</li>
          ))}
          <li>Au formulaire : la notice d’information de votre entreprise et une case d’accord non cochée.</li>
        </ul>
      </div>
      <div>
        <h3>Règles de TVA de la configuration</h3>
        <ul>
          {sample.vatRules.map((rule) => (
            <li>{capitalize(rule)}</li>
          ))}
        </ul>
        <p class="muted">
          Ces règles sont celles de la démo : faites-les valider par votre comptable pour votre entreprise. Le taux définitif reste
          celui de votre devis.
        </p>
      </div>
    </div>
  );
}

export function tradePage(ctx: SiteContext, trade: ResolvedTrade): PageSpec {
  const content = trade.content;
  const sample = ctx.samples.get(trade.id);
  if (!content || !sample) throw new Error(`Page du métier ${trade.id} : contenu ou démo absents.`);
  const others = ctx.ready.filter((other) => other.id !== trade.id);
  const name = `Estimateur ${trade.label}`;

  const main = (
    <>
      <Breadcrumbs crumbs={[{ name, path: trade.path }]} />
      <section class="hero hero--trade" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">{content.h1}</h1>
          {content.intro.map((paragraph, index) => (
            <p class={index === 0 ? 'hero__lead' : undefined}>{paragraph}</p>
          ))}
          <CallToAction ctx={ctx} trade={trade} />
        </div>
        <div class="wrap hero__demo">
          <p class="try">{content.tryIt}</p>
          <DemoEmbed ctx={ctx} trade={trade} title={`Démo en direct : ${name.toLowerCase()}`} />
        </div>
      </section>

      <Section id="questions" title="Les questions posées à vos visiteurs" tone="alt">
        <Questions sample={sample} />
      </Section>

      <Section id="prix" title="Comment le prix est construit">
        <PriceStructure sample={sample} ctx={ctx} />
      </Section>

      <Section id="demande" title="La demande que vous recevez" tone="alt">
        <ExampleEmail sample={sample} />
      </Section>

      <Section id="mentions" title="Mentions et règles intégrées">
        <Mentions sample={sample} />
      </Section>

      <Section id="questions-frequentes" title={`Questions fréquentes sur l’estimateur ${trade.label}`} tone="alt">
        <FaqList items={content.faq} />
      </Section>

      <CtaBand
        ctx={ctx}
        trade={trade}
        title={`Votre estimateur ${trade.label}, à vos couleurs`}
        text="Nous préparons une démo pour votre entreprise, à une adresse privée et non indexée, et vous en envoyons le lien par email."
      />

      {others.length > 0 ? (
        <nav class="wrap others" aria-label="Autres démos">
          <p>
            Autres démos :{' '}
            {others.map((other, index) => (
              <>
                {index > 0 ? ' · ' : ''}
                <a href={other.path}>Estimateur {other.label}</a>
              </>
            ))}
          </p>
        </nav>
      ) : null}
    </>
  );

  return {
    path: trade.path,
    title: pageTitle(content.metaTitle, ctx.config.brand.name),
    description: content.metaDescription,
    index: true,
    crumbs: [{ name, path: trade.path }],
    jsonLd: [faqJsonLd(content.faq)],
    main,
    scripts: [demoScript(trade)],
  };
}

/** Trade without a demonstration, when `demos.unavailable` is `preparing`: an honest page, never indexed. */
export function preparingPage(ctx: SiteContext, trade: ResolvedTrade): PageSpec {
  const name = `Estimateur ${trade.label}`;
  const main = (
    <>
      <Breadcrumbs crumbs={[{ name, path: trade.path }]} />
      <section class="hero" aria-labelledby="hero-titre">
        <div class="wrap">
          <h1 id="hero-titre">
            {name} : démo en préparation
          </h1>
          <p class="hero__lead">
            La démo de ce métier n’est pas encore en ligne. Indiquez-nous votre métier : nous vous dirons ce qui est possible pour
            votre entreprise.
          </p>
          <CallToAction ctx={ctx} trade={trade} />
          {ctx.ready.length > 0 ? (
            <p>
              Démos disponibles :{' '}
              {ctx.ready.map((other, index) => (
                <>
                  {index > 0 ? ' · ' : ''}
                  <a href={other.path}>{other.label}</a>
                </>
              ))}
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
  return {
    path: trade.path,
    title: pageTitle(`${name} : démo en préparation`, ctx.config.brand.name),
    description: `La démo de l’estimateur ${trade.label} n’est pas encore en ligne.`,
    index: false,
    crumbs: [{ name, path: trade.path }],
    jsonLd: [],
    main,
    scripts: [],
  };
}
