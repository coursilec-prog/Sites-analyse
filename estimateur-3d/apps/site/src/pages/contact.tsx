import { consentVersion } from '@e3d/legal';
import { TRADE_IDS } from '@e3d/core';
import { Breadcrumbs } from '../components';
import { isTodo, type SiteConfig } from '../config';
import { tradeLabel } from '../data';
import type { PageSpec, SiteContext } from '../page';
import { capitalize, elided, fr } from '../text';
import { pageTitle } from './shared';

/** Version of the form, sent with each request (it changes when a field or a text changes). */
export const FORM_VERSION = 'demo-2026-12';

/** Field names, shared with the script of the form and the local test endpoint. */
export const FORM_FIELDS = {
  company: 'entreprise',
  website: 'site',
  trade: 'metier',
  email: 'email',
  consent: 'accord',
  consentText: 'accord_texte',
  consentVersion: 'accord_version',
  formVersion: 'formulaire',
  honeypot: 'telecopie',
} as const;

export function consentText(config: SiteConfig): string {
  return fr(`J’accepte ${elided('que', config.brand.name)} utilise ces informations pour préparer ma démo et me répondre par email.`);
}

function Controller({ config }: { config: SiteConfig }) {
  return isTodo(config.publisher.name) ? <mark class="todo">{config.publisher.name}</mark> : <>{config.publisher.name}</>;
}

export function demoPage(ctx: SiteContext): PageSpec {
  const { config } = ctx;
  const text = consentText(config);
  const privacy = ctx.legal.find((doc) => doc.id === 'confidentialite');

  const main = (
    <>
      <Breadcrumbs crumbs={[{ name: 'Demander une démo', path: '/demo/' }]} />
      <section class="hero hero--form" aria-labelledby="hero-titre">
        <div class="wrap split split--form">
          <div>
            <h1 id="hero-titre">Demander une démo pour votre entreprise</h1>
            <p class="hero__lead">Quatre champs, et nous préparons une démo de l’estimateur pour votre métier, à vos couleurs.</p>
            <h2 class="h3">Ce qui se passe ensuite</h2>
            <ol class="next">
              <li>Nous préparons la démo à partir de votre métier et des couleurs de votre site.</li>
              <li>
                Vous en recevez le lien par email. Elle est placée à une adresse privée, non indexée, ne reprend pas votre logo et porte
                la mention « maquette non contractuelle ».
              </li>
              <li>Si elle vous convient, nous vous envoyons une proposition écrite. Sinon, la démo est supprimée sur simple demande.</li>
            </ol>
            <p>
              Votre métier n’a pas encore de démo en ligne ? Choisissez-le quand même, ou « Autre métier » : nous vous répondrons sur
              ce qui est possible.
            </p>
            <p>
              Vous pouvez aussi écrire à <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>.
              {config.booking.url ? (
                <>
                  {' '}
                  Ou <a href={config.booking.url}>réserver 20 minutes</a> pour en parler.
                </>
              ) : null}
            </p>
          </div>

          <form
            class="form"
            id="contact"
            method="post"
            action={ctx.formAction}
            data-email={config.contactEmail}
            aria-labelledby="form-titre"
          >
            <h2 id="form-titre" class="h3">
              Votre demande
            </h2>
            <div class="form__errors" role="alert" tabIndex={-1} hidden />
            <p class="muted">Tous les champs sont obligatoires, sauf l’adresse du site.</p>
            <div class="field">
              <label for="entreprise">Nom de votre entreprise</label>
              <input id="entreprise" name={FORM_FIELDS.company} type="text" required maxLength={120} autocomplete="organization" />
            </div>
            <div class="field">
              <label for="site">
                Adresse de votre site <span class="optional">(facultatif)</span>
              </label>
              <input
                id="site"
                name={FORM_FIELDS.website}
                type="text"
                inputMode="url"
                maxLength={200}
                autocomplete="url"
                aria-describedby="site-aide"
              />
              <p class="field__hint" id="site-aide">
                Pour reprendre vos couleurs dans la démo.
              </p>
            </div>
            <div class="field">
              <label for="metier">Votre métier</label>
              <select id="metier" name={FORM_FIELDS.trade} required>
                <option value="">Choisir votre métier</option>
                {TRADE_IDS.map((id) => (
                  <option value={id}>{capitalize(tradeLabel(id))}</option>
                ))}
                <option value="autre">Autre métier</option>
              </select>
            </div>
            <div class="field">
              <label for="email">Email professionnel</label>
              <input
                id="email"
                name={FORM_FIELDS.email}
                type="email"
                required
                maxLength={200}
                autocomplete="email"
                inputMode="email"
                aria-describedby="email-aide"
              />
              <p class="field__hint" id="email-aide">
                Nous y envoyons le lien de votre démo.
              </p>
            </div>
            <div class="field field--hp" aria-hidden="true">
              <label for="telecopie">Ne pas remplir ce champ</label>
              <input id="telecopie" name={FORM_FIELDS.honeypot} type="text" tabIndex={-1} autocomplete="off" />
            </div>
            <div class="check">
              <input id="accord" name={FORM_FIELDS.consent} type="checkbox" value="oui" required aria-describedby="notice" />
              <label for="accord">{text}</label>
            </div>
            <input type="hidden" name={FORM_FIELDS.consentText} value={text} />
            <input type="hidden" name={FORM_FIELDS.consentVersion} value={consentVersion('recontact', text)} />
            <input type="hidden" name={FORM_FIELDS.formVersion} value={FORM_VERSION} />
            <p class="notice" id="notice">
              <Controller config={config} /> traite ces informations pour préparer votre démo et vous répondre. Elles sont conservées
              3 ans au plus après notre dernier échange et ne sont ni vendues ni louées. Vous pouvez y accéder, les faire rectifier ou
              effacer et retirer votre accord en écrivant à {config.contactEmail}. Détails :{' '}
              <a href={privacy?.path ?? '/confidentialite/'}>politique de confidentialité</a>.
            </p>
            <button class="btn" type="submit">
              Envoyer ma demande
            </button>
            <p class="form__status" role="status" aria-live="polite" />
          </form>
        </div>
      </section>
    </>
  );

  return {
    path: '/demo/',
    title: pageTitle('Demander une démo à vos couleurs', config.brand.name),
    description:
      'Quatre champs pour recevoir une démo de l’estimateur pour votre métier, à vos couleurs, à une adresse privée et non indexée.',
    index: true,
    crumbs: [{ name: 'Demander une démo', path: '/demo/' }],
    jsonLd: [],
    main,
    scripts: [{ src: ctx.contactScript, loading: 'defer' }],
  };
}

/** Where the form leads without JavaScript, once the request is accepted. Never indexed. */
export function thanksPage(ctx: SiteContext): PageSpec {
  const main = (
    <section class="hero" aria-labelledby="hero-titre">
      <div class="wrap wrap--narrow">
        <h1 id="hero-titre">Demande envoyée</h1>
        <p class="hero__lead">
          Merci. Nous vous répondons par email, à l’adresse indiquée, avec le lien de votre démo ou une réponse sur votre métier.
        </p>
        {ctx.ready.length > 0 ? (
          <p>
            En attendant, essayez les démos en ligne :{' '}
            {ctx.ready.map((trade, index) => (
              <>
                {index > 0 ? ' · ' : ''}
                <a href={trade.path}>{trade.label}</a>
              </>
            ))}
          </p>
        ) : null}
        <p>
          <a href="/">Retour à l’accueil</a>
        </p>
      </div>
    </section>
  );
  return {
    path: '/demo/merci/',
    title: pageTitle('Demande envoyée', ctx.config.brand.name),
    description: 'Votre demande de démo est envoyée.',
    index: false,
    crumbs: [],
    jsonLd: [],
    main,
    scripts: [],
  };
}
