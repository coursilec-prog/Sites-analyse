/**
 * Root of the estimator: header, live 3D view, steps, result, contact form, footer.
 * Everything displayed comes from the trade template and the client configuration.
 */
import { buildLeadSummary, buildShareHash, formatQuantity } from '@e3d/core';
import type { ClientConfig, TradeTemplate } from '@e3d/core';
import { renderFallbackSvg } from '@e3d/scene3d';
import type { SceneHandle } from '@e3d/scene3d';
import type { JSX } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useEstimator } from '../state';
import type { LeadSource } from '../state';
import { ui } from '../strings';
import { Footer, Header, ShareButton } from './Chrome';
import { cx, MentionText } from './common';
import { ContactForm, Success } from './Contact';
import { DemoBanner, DemoFooter } from './Demo';
import type { DemoMode } from './Demo';
import { Icon } from './icons';
import { PrintSheet } from './PrintSheet';
import { ResultPanel } from './ResultPanel';
import { ScenePanel } from './ScenePanel';
import { StepForm, StepIndicator } from './Steps';

export interface EstimatorAppProps {
  template: TradeTemplate;
  client: ClientConfig;
  /** Public site key of the anti-robot widget. */
  turnstileSiteKey: string;
  /** `location.hash` at load. */
  initialHash?: string;
  source: LeadSource;
  /** Displayed inside an iframe: no outer margin, no viewport units. */
  embedded?: boolean;
  /** Start in presentation mode. */
  presentation?: boolean;
  endpoint?: string;
  /** Builds the address of a share link from its hash. Defaults to the current page, without its query. */
  shareUrl?: (hash: string) => string;
  onStep?: (detail: { step: string; index: number }) => void;
  onLeadSent?: (detail: { trade: string }) => void;
  /**
   * Prospect demonstration: permanent banner, prices labelled as examples, a form that sends nothing,
   * no anti-robot widget, no address service, no printable summary. Absent for a client.
   */
  demo?: DemoMode | undefined;
}

const MAX_CHIPS = 3;

/**
 * Once the page has moved to a step title, the header is shown whole or not at all: never cut by the
 * top of the window, nor left half under the banner of a prospect demonstration. The smaller of the
 * two moves the page allows is made; the title stays in view either way (it sits lower than the
 * header is high).
 */
function settleHeader(app: HTMLElement | null): void {
  const header = app?.querySelector('.header');
  if (!app || !header) return;
  const cover = app.querySelector('.demo-banner')?.getBoundingClientRect().bottom ?? 0;
  const { top, bottom } = header.getBoundingClientRect();
  if (top >= cover - 0.5 || bottom <= cover + 0.5) return;
  const up = cover - top;
  const down = bottom - cover;
  // A short page may not scroll far enough to hide it: the header is then shown.
  const room = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  window.scrollBy(0, up <= down || down > room ? -up : down);
}

export function EstimatorApp(props: EstimatorAppProps): JSX.Element {
  const { template, client, embedded = false, demo } = props;
  const startedAt = useMemo(() => performance.now(), []);
  const estimator = useEstimator({
    template,
    client,
    initialHash: props.initialHash,
    source: props.source,
    endpoint: props.endpoint,
    startedAt,
    onStep: props.onStep,
    onLeadSent: props.onLeadSent,
  });
  const { journey, step, stepIndex, steps, atResult, resultVisible, estimate, submission } = estimator;
  const sent = submission.status === 'sent';
  // Neither presentation mode nor share link in a prospect demonstration: the buttons are not there.
  const [presentation, setPresentation] = useState(props.presentation === true && !embedded && !demo);
  const [printImage, setPrintImage] = useState<string | null>(null);
  const scene = useRef<SceneHandle | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  // A new step: the focus goes to its title, which is brought back under the 3D view. Done as soon as
  // the step is rendered (layout effect): a deferred move could pull back the focus of a quick Tab.
  useLayoutEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: 'start' });
    settleHeader(root.current);
  }, [journey.stepId]);

  useEffect(() => {
    if (!presentation) return undefined;
    const onChange = (): void => {
      if (!document.fullscreenElement) setPresentation(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [presentation]);

  useEffect(
    () => () => {
      if (printImage?.startsWith('blob:')) URL.revokeObjectURL(printImage);
    },
    [printImage],
  );

  const togglePresentation = useCallback(() => {
    setPresentation((current) => {
      const next = !current;
      try {
        if (next) void document.documentElement.requestFullscreen?.().catch(() => undefined);
        else if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
      } catch {
        // Full screen refused: the layout alone changes.
      }
      return next;
    });
  }, []);

  const getShareLink = useCallback((): string => {
    const hash = buildShareHash(template, journey.input, client);
    return props.shareUrl ? props.shareUrl(hash) : `${window.location.origin}${window.location.pathname}${hash}`;
  }, [template, client, journey.input, props.shareUrl]);

  const print = useCallback(async (): Promise<void> => {
    let image: string | null = null;
    try {
      const blob = await scene.current?.snapshot();
      if (blob) image = URL.createObjectURL(blob);
    } catch {
      image = null;
    }
    setPrintImage(image);
    // Wait for the picture to be in the page and decoded before opening the print dialog.
    await new Promise((resolve) => setTimeout(resolve, 60));
    const picture = document.querySelector<HTMLImageElement>('.print-sheet__image');
    await picture?.decode().catch(() => undefined);
    window.print();
  }, []);

  const chips = useMemo(
    () =>
      Object.values(estimate?.derived ?? {})
        .filter((quantity) => Number.isFinite(quantity.value))
        .slice(0, MAX_CHIPS),
    [estimate],
  );

  // A demonstration prints no summary: a sheet with the company name would look like its document.
  const printable = atResult && resultVisible && estimate !== null && !demo;
  const summary = useMemo(
    () => (printable ? buildLeadSummary(template, client, journey.input) : []),
    [printable, template, client, journey.input],
  );
  const fallbackImage = useMemo(
    () =>
      printable && estimator.preset && estimator.sceneParams
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderFallbackSvg(estimator.preset, estimator.sceneParams))}`
        : null,
    [printable, estimator.preset, estimator.sceneParams],
  );

  if (!step) return <div class="app" />;

  const heading = atResult ? (client.flags.hidePrice ? ui.result.hiddenPrice : ui.steps.result) : step.title;

  return (
    <div
      ref={root}
      class={cx('app', embedded && 'app--embed', presentation && 'app--presentation', printable && 'app--printable', demo && 'app--demo')}
      data-view={atResult ? (sent ? 'sent' : 'result') : 'config'}
      data-step={step.id}
    >
      {demo ? <DemoBanner text={demo.banner} /> : null}
      {estimator.mentions.top.length > 0 ? (
        <div class="banner">
          {estimator.mentions.top.map((mention) => (
            <p key={mention.id}>
              <MentionText mention={mention} />
            </p>
          ))}
        </div>
      ) : null}
      <Header
        client={client}
        template={template}
        getShareLink={demo ? undefined : getShareLink}
        presentation={presentation}
        onTogglePresentation={embedded || demo ? undefined : togglePresentation}
      />
      <main class="layout">
        <div class="stage">
          {estimator.preset && estimator.sceneParams ? (
            <ScenePanel
              preset={estimator.preset}
              params={estimator.sceneParams}
              onHandle={(handle) => {
                scene.current = handle;
              }}
            >
              {chips.length > 0 ? (
                <ul class="chips">
                  {chips.map((quantity) => (
                    <li key={quantity.id} class="chip">
                      <span class="chip__label">{quantity.label}</span>
                      <span class="chip__value">{formatQuantity(quantity.value, quantity.unit).trim()}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </ScenePanel>
          ) : null}
        </div>

        <div class="panel">
          <StepIndicator steps={steps} index={stepIndex} completed={journey.completedSteps} locked={sent || submission.status === 'sending'} onGoTo={estimator.goTo} />

          {sent ? (
            <Success client={client} reference={submission.reference}>
              {printable ? (
                <button class="button button--secondary" type="button" onClick={() => void print()}>
                  <Icon name="printer" size={18} />
                  <span>{ui.success.print}</span>
                </button>
              ) : null}
              <ShareButton getLink={getShareLink} label={ui.success.share} variant="secondary" />
            </Success>
          ) : null}

          <h2 class="panel__title" tabIndex={-1} ref={title}>
            {heading}
          </h2>

          {atResult ? (
            <>
              <ResultPanel
                client={client}
                estimate={estimate}
                sections={estimator.sections}
                offers={estimator.offers}
                mentions={{ underPrice: estimator.mentions.underPrice, result: estimator.mentions.result }}
                visible={resultVisible}
                priceLabel={demo?.priceLabel}
                locked={sent || submission.status === 'sending'}
                onChooseOffer={estimator.chooseOffer}
                onContact={
                  sent
                    ? undefined
                    : () => {
                        const first = document.getElementById('e3d-contact-firstName');
                        first?.focus({ preventScroll: true });
                        document.getElementById('e3d-contact-title')?.scrollIntoView({ block: 'start' });
                      }
                }
              />
              {sent ? null : (
                <>
                  <div class="panel__tools">
                    <button class="button button--ghost button--small" type="button" onClick={estimator.back} disabled={submission.status === 'sending'}>
                      <Icon name="arrow-left" size={18} />
                      <span>{ui.result.edit}</span>
                    </button>
                    {printable ? (
                      <button class="button button--ghost button--small" type="button" onClick={() => void print()}>
                        <Icon name="printer" size={18} />
                        <span>{ui.print.button}</span>
                      </button>
                    ) : null}
                  </div>
                  <ContactForm
                    step={step}
                    client={client}
                    consents={estimator.consents}
                    mentions={estimator.mentions.form}
                    submission={submission}
                    turnstileSiteKey={props.turnstileSiteKey}
                    onSubmit={estimator.submit}
                    demo={demo !== undefined}
                  />
                </>
              )}
            </>
          ) : (
            <StepForm
              key={step.id}
              step={step}
              fields={estimator.fields}
              client={client}
              values={journey.input}
              errors={estimator.errors}
              errorTick={estimator.errorTick}
              canGoBack={stepIndex > 0}
              addressSuggestions={!demo}
              onChange={estimator.setValue}
              onNext={estimator.next}
              onBack={estimator.back}
            />
          )}
        </div>
      </main>
      {demo ? <DemoFooter editor={demo.editor} /> : <Footer client={client} />}
      {printable && estimate ? (
        <PrintSheet
          template={template}
          client={client}
          estimate={estimate}
          sections={estimator.sections}
          summary={summary}
          mentions={estimator.mentions.print}
          image={printImage ?? fallbackImage}
          reference={submission.status === 'sent' ? submission.reference : null}
          date={new Date()}
        />
      ) : null}
    </div>
  );
}
