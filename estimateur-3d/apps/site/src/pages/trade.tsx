import { Breadcrumbs, CallToAction, CtaBand, DemoEmbed, FaqList, listing, Section } from '../components';
import { priceHT } from '../content/offer';
import { FICTITIOUS_CONTACT, type ResolvedTrade, type TradeSample } from '../data';
import type { PageSpec, SiteContext } from '../page';
import { capitalize, euros, frenchDate, NBSP, percent } from '../text';
import { faqJsonLd } from '../seo';
import { commonMentionIds, commonQuestionKeys, demoScript, pageTitle, questionKey } from './shared';

/** Short names of the questions most published estimators ask, said once instead of listed again. */
const COMMON_QUESTION_NAMES: Record<string, string> = {
  ral: 'la couleur',
  logementPlus2Ans: 'l’ancienneté du logement',
  delai: 'le délai du projet',
};

/** « le code postal du chantier », « le code postal du bien »: the label of the trade, with its article. */
function commonQuestionName(question: { id: string; label: string }): string {
  if (question.id === 'cp') return `le ${question.label.charAt(0).toLowerCase()}${question.label.slice(1)}`;
  return COMMON_QUESTION_NAMES[question.id] ?? question.label.replace(/\s*\?$/, '').toLowerCase();
}

/**
 * Immobilier: the estimator gives the value of a property from the DVF sales of its sector, not
 * the price of a job: no line of work, no VAT, no price grid.
 */
export function isValuation(sample: TradeSample | undefined): boolean {
  return sample?.estimate.valuation !== undefined;
}

type Question = TradeSample['steps'][number]['questions'][number];

/** Two variants of a question in one step (the shapes of a shell, of a concrete pool): listed once, all options together. */
function mergeSameLabel(questions: readonly Question[]): Question[] {
  const merged = new Map<string, Question>();
  for (const question of questions) {
    const seen = merged.get(question.label);
    if (seen) merged.set(question.label, { ...seen, options: [...new Set([...seen.options, ...question.options])] });
    else merged.set(question.label, question);
  }
  return [...merged.values()];
}

function Questions({ sample, common }: { sample: TradeSample; common: ReadonlySet<string> }) {
  const steps = sample.steps
    .map((step) => ({ ...step, questions: mergeSameLabel(step.questions.filter((question) => !common.has(questionKey(question)))) }))
    .filter((step) => step.questions.length > 0);
  const shared = sample.steps
    .flatMap((step) => step.questions)
    .filter((question) => common.has(questionKey(question)))
    .map(commonQuestionName);
  return (
    <>
      <ol class="journey">
        {steps.map((step) => (
          <li>
            <h3>{step.title}</h3>
            <ul>
              {step.questions.map((question) => (
                <li>
                  {question.label}
                  {question.options.length > 0 ? (
                    <span class="muted">
                      {question.label.trim().endsWith('?') ? ' ' : ' : '}
                      {question.options.join(', ')}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {shared.length > 0 ? <p>Comme dans la plupart des estimateurs, le visiteur indique aussi {listing(shared)}.</p> : null}
    </>
  );
}

function PriceStructure({ sample, ctx }: { sample: TradeSample; ctx: SiteContext }) {
  const { estimate } = sample;
  return (
    <>
      <p>Pour la configuration de départ de la démo, l’estimateur chiffre ces postes, chacun avec son taux de TVA :</p>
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
        Un poste que votre grille ne chiffre pas s’affiche « sur devis ». <a href="/methode/#calibrage">Le calibrage de la grille</a>{' '}
        est expliqué page Fonctionnement ; l’estimateur complet coûte {priceHT(ctx.config)}, en une fois.
      </p>
    </>
  );
}

const PROPERTY_NAMES = { appartement: 'un appartement', maison: 'une maison' } as const;

/** Immobilier: from the median price of the sales of the sector to the range, step by step. */
function ValuationStructure({ sample, ctx }: { sample: TradeSample; ctx: SiteContext }) {
  const valuation = sample.estimate.valuation!;
  const market = valuation.market;
  return (
    <>
      <p>
        Pour le bien de départ de la démo, {PROPERTY_NAMES[valuation.propertyType]} de {valuation.surface}
        {NBSP}m²{valuation.sector ? ` dans le secteur ${valuation.sector.label}` : ''}, l’estimateur part du prix médian au m² des
        ventes de ce secteur{market ? `, du ${frenchDate(market.period.from)} au ${frenchDate(market.period.to)}` : ''}, ramenées à
        un bien de référence. Il ne lit que des ventes agrégées par secteur, jamais une vente isolée.
      </p>
      {valuation.adjustments.length > 0 ? (
        <>
          <p>Il applique ensuite chaque ajustement, avec son effet et sa source :</p>
          <ul class="lines">
            {valuation.adjustments.map((adjustment) => (
              <li>
                <span>
                  {adjustment.label}
                  <br />
                  <span class="muted">{adjustment.origin === 'dvf' ? 'Mesuré sur les ventes du secteur' : adjustment.source.label}</span>
                </span>
                <span>
                  {adjustment.effect < 0 ? '−' : '+'}
                  {percent(Math.abs(adjustment.effect))}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p>
        Il en tire une fourchette de valeur, un prix au m² et un indice de confiance. Hors des secteurs couverts, ou avec trop peu
        de ventes comparables, il n’affiche aucune fourchette et propose une visite. Une caractéristique sans repère de prix publié
        n’est pas prise en compte, et le visiteur en est averti.
      </p>
      <p>L’estimateur complet coûte {priceHT(ctx.config)}, en une fois.</p>
    </>
  );
}

function ExampleEmail({ sample, common }: { sample: TradeSample; common: ReadonlySet<string> }) {
  const { lead, template } = sample;
  const estimate = lead.estimate;
  const hidden = new Set(
    sample.steps
      .flatMap((step) => step.questions)
      .filter((question) => question.id !== 'cp' && common.has(questionKey(question)))
      .flatMap((question) => (template.fields[question.id] ? [template.fields[question.id]!.label] : [])),
  );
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
              {FICTITIOUS_CONTACT.firstName} {FICTITIOUS_CONTACT.lastName} · {FICTITIOUS_CONTACT.email} ·{' '}
              {FICTITIOUS_CONTACT.phone.replaceAll(' ', NBSP)}
            </dd>
          </div>
          {estimate ? (
            <div>
              <dt>{estimate.valuation ? 'Fourchette de valeur' : 'Fourchette affichée'}</dt>
              <dd>
                {euros(estimate.lowTTC)} à {euros(estimate.highTTC)}
                {estimate.valuation ? '' : ' TTC'}
              </dd>
            </div>
          ) : null}
          {estimate?.valuation ? (
            <div>
              <dt>Secteur</dt>
              <dd>{estimate.valuation.sector}</dd>
            </div>
          ) : null}
          {lead.project.summary
            .filter((row) => !hidden.has(row.label))
            .map((row) => (
              <div>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
        </dl>
      </div>
      <p class="muted">
        Extrait d’un exemple fictif produit par la démo. L’email complet donne aussi{' '}
        {estimate?.valuation ? 'le détail du calcul (ventes comparables, ajustements)' : 'le détail par poste'}, les raisons du
        score, la preuve des consentements et les données en pièce jointe (lead.json).
      </p>
    </>
  );
}

/** Short names of the mentions several published estimators show, quoted in full on the page « Fonctionnement ». */
const COMMON_MENTION_NAMES: Record<string, string> = {
  'estimation-indicative': 'estimation indicative et non contractuelle',
  urbanisme: 'formalités d’urbanisme à confirmer en mairie',
  'taxe-amenagement': 'taxe d’aménagement à confirmer en mairie',
  'france-renov': 'renvoi vers le service public France Rénov’',
};

function Mentions({ sample, common }: { sample: TradeSample; common: ReadonlySet<string> }) {
  const shared = sample.mentions.filter((mention) => common.has(mention.id));
  const own = sample.mentions.filter((mention) => !common.has(mention.id));
  return (
    <div class="split split--even">
      <div>
        <h3>Mentions verrouillées</h3>
        {shared.length > 0 ? (
          <p>
            Sous {isValuation(sample) ? 'la fourchette' : 'le prix'},{' '}
            <a href="/methode/#mentions">les mentions communes à plusieurs estimateurs</a> :{' '}
            {listing(shared.map((mention) => COMMON_MENTION_NAMES[mention.id] ?? mention.text))}.
            {own.length > 0 ? ' Et pour ce métier :' : null}
          </p>
        ) : null}
        {own.length > 0 ? (
          <ul>
            {own.map((mention) => (
              <li>
                {mention.text}
                {mention.link ? ' (lien vers votre page)' : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {isValuation(sample) ? <MarketSource sample={sample} /> : <VatRules sample={sample} />}
    </div>
  );
}

function VatRules({ sample }: { sample: TradeSample }) {
  return (
    <div>
      <h3>Règles de TVA de la configuration</h3>
      <ul>
        {sample.vatRules.map((rule) => (
          <li>{capitalize(rule)}</li>
        ))}
      </ul>
      <p class="muted">Règles de la démo, à faire valider par votre comptable ; le taux définitif reste celui du devis.</p>
    </div>
  );
}

/** Immobilier: where the sales come from, instead of VAT rules (a property value carries none). */
function MarketSource({ sample }: { sample: TradeSample }) {
  const market = sample.client.market;
  return (
    <div>
      <h3>Données de marché de la configuration</h3>
      {market ? (
        <ul>
          <li>
            {market.source.label}, {market.source.license}, mise à jour du {frenchDate(market.source.updatedAt)}
          </li>
          <li>
            Ventes du {frenchDate(market.period.from)} au {frenchDate(market.period.to)}, agrégées par secteur
          </li>
        </ul>
      ) : null}
      <p class="muted">Données de la démo : votre estimateur reprend les ventes DVF des secteurs que vous couvrez.</p>
    </div>
  );
}

export function tradePage(ctx: SiteContext, trade: ResolvedTrade): PageSpec {
  const content = trade.content;
  const sample = ctx.samples.get(trade.id);
  if (!content || !sample) throw new Error(`Page du métier ${trade.id} : contenu ou démo absents.`);
  const others = ctx.ready.filter((other) => other.id !== trade.id);
  const name = `Estimateur ${trade.label}`;
  const common = commonQuestionKeys(ctx);
  const commonMentions = commonMentionIds(ctx);
  const valuation = isValuation(sample);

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
        <Questions sample={sample} common={common} />
      </Section>

      <Section id="prix" title={valuation ? 'Comment la fourchette est construite' : 'Comment le prix est construit'}>
        {valuation ? <ValuationStructure sample={sample} ctx={ctx} /> : <PriceStructure sample={sample} ctx={ctx} />}
      </Section>

      <Section id="demande" title="La demande que vous recevez" tone="alt">
        <ExampleEmail sample={sample} common={common} />
      </Section>

      <Section id="mentions" title="Mentions et règles intégrées">
        <Mentions sample={sample} common={commonMentions} />
      </Section>

      <Section id="questions-frequentes" title={`Questions fréquentes sur l’estimateur ${trade.label}`} tone="alt">
        <FaqList items={content.faq} />
      </Section>

      <CtaBand
        ctx={ctx}
        trade={trade}
        title={`Votre estimateur ${trade.label}, à vos couleurs`}
        text={`Nous préparons une démo pour votre ${valuation ? 'agence' : 'entreprise'}, à une adresse privée et non indexée, et vous en envoyons le lien par email.`}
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
