/**
 * Entry of the estimator page. Everything about the visitor read here (campaign tags, referrer)
 * stays in memory until the request is sent: nothing is written to a storage API or to the URL.
 * A prospect demonstration (`demo`, set by its build only) past its date shows that it has expired,
 * instead of the estimator.
 */
import { emitEmbedEvent, initEmbedChild } from '@e3d/embed';
import { DemoExpired, EstimatorApp } from '@e3d/ui';
import '@e3d/ui/styles.css';
import { render } from 'preact';
import { client, demo, template, turnstileSiteKey } from 'virtual:e3d-client';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;

const embed = initEmbedChild({ allowedParentOrigins: client.domain.embedOrigins });
const query = new URLSearchParams(window.location.search);

const utm: Record<string, string> = {};
for (const key of UTM_KEYS) {
  const value = query.get(key)?.trim();
  if (value) utm[key] = value.slice(0, 200);
}

const root = document.getElementById('app');
const expired = demo !== null && !(Date.now() < Date.parse(demo.expiresAt));
if (root && expired) {
  document.title = 'Démonstration expirée';
  render(<DemoExpired />, root);
} else if (root) {
  render(
    <EstimatorApp
      template={template}
      client={client}
      turnstileSiteKey={turnstileSiteKey}
      initialHash={window.location.hash}
      source={{
        ...(Object.keys(utm).length > 0 ? { utm } : {}),
        ...(document.referrer ? { referrer: document.referrer.slice(0, 500) } : {}),
        page: `${window.location.origin}${window.location.pathname}`,
        embed: embed.embedded,
      }}
      embedded={embed.embedded}
      presentation={query.get('presentation') === '1'}
      demo={demo ? { banner: demo.banner, priceLabel: demo.priceLabel, editor: demo.editor ?? undefined } : undefined}
      onStep={(detail) => {
        emitEmbedEvent('e3d:step', detail);
        embed.refresh();
      }}
      onLeadSent={(detail) => {
        emitEmbedEvent('e3d:lead-sent', detail);
        embed.refresh();
      }}
    />,
    root,
  );
}
