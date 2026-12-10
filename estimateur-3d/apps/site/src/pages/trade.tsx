import { Breadcrumbs, CallToAction, CtaBand, DemoEmbed, FaqList, listing, Section } from '../components';
import { priceHT } from '../content/offer';
import { FICTITIOUS_CONTACT, type ResolvedTrade, type TradeSample } from '../data';
import type { PageSpec, SiteContext } from '../page';
import { capitalize, euros, NBSP, percent } from '../text';
import { faqJsonLd } from '../seo';
import { commonMentionIds, commonQuestionIds, demoScript, pageTitle } from './shared';

/** Short names of the questions every published estimator asks, said once instead of listed again. */
const COMMON_QUESTION_NAMES: Record<string, string> = {
  ral: 'la couleur',
  cp: 'le code postal du chantier',
  logementPlus2Ans: 'l’ancienneté du logement',
  delai: 'le délai du projet',
};

function Questions({ sample, common }: { sample: TradeSample; common: ReadonlySet<string> }) {
  const steps = sample.steps
    .map((step) => ({ ...step, questions: step.questions.filter((question) => !common.has(question.id)) }))
    .filter((step) => step.questions.length > 0);
  const shared = sample.steps
    .flatMap((step) => step.questions)
    .filter((question) => common.has(question.id))
    .map((question) => COMMON_QUESTION_NAMES[question.id] ?? question.label.replace(/\s*\?$/, '').toLowerCase());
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
      {shared.length > 0 ? <p>Puis, comme dans chaque estimateur : {listing(shared)}.</p> : null}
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

function ExampleEmail({ sample, common }: { sample: TradeSample; common: ReadonlySet<string> }) {
  const { lead, template } = sample;
  const estimate = lead.estimate;
  const hidden = new Set(
    [...common].filter((id) => id !== 'cp').flatMap((id) => (template.fields[id] ? [template.fields[id]!.label] : [])),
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
              <dt>Fourchette affichée</dt>
              <dd>
                {euros(estimate.lowTTC)} à {euros(estimate.highTTC)} TTC
              </dd>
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
        Extrait d’un exemple fictif produit par la démo. L’email complet donne aussi le détail par poste, les raisons du score, la
        preuve des consentements et les données en pièce jointe (lead.json).
      </p>
    </>
  );
}

/** Short names of the mentions every published estimator shows, quoted in full on the page « Fonctionnement ». */
const COMMON_MENTION_NAMES: Record<string, string> = {
  'estimation-indicative': 'estimation indicative et non contractuelle',
  urbanisme: 'formalités d’urbanisme à confirmer en mairie',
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
            Sous le prix, <a href="/methode/#mentions">les mentions de chaque estimateur</a> :{' '}
            {listing(shared.map((mention) => COMMON_MENTION_NAMES[mention.id] ?? mention.text))}.
            {own.length > 0 ? ' Et pour ce métier :' : null}
          </p>
        ) : null}
        {own.length > 0 ? (
          <ul>
            {own.map((mention) => (
              <li>{mention.text}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <div>
        <h3>Règles de TVA de la configuration</h3>
        <ul>
          {sample.vatRules.map((rule) => (
            <li>{capitalize(rule)}</li>
          ))}
        </ul>
        <p class="muted">Règles de la démo, à faire valider par votre comptable ; le taux définitif reste celui du devis.</p>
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
  const common = commonQuestionIds(ctx);
  const commonMentions = commonMentionIds(ctx);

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

      <Section id="prix" title="Comment le prix est construit">
        <PriceStructure sample={sample} ctx={ctx} />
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
