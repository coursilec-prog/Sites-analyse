/**
 * Result panel: the blocks listed by the template, in its order. The amount is always a range,
 * and every figure comes from the engine: nothing is computed here.
 */
import { formatArea, formatDateFr, formatEuro, formatNumber, formatPercent, formatQuantity } from '@e3d/core';
import type { ClientConfig, EstimateLine, Notice, PropertyValuation, PublicEstimate, SeparateItem, Source } from '@e3d/core';
import type { Mention } from '@e3d/legal';
import type { ComponentChildren, JSX } from 'preact';
import { contactTexts, detailRow, detailTotals, formatDetailEuro, type ResultSection } from '../model';
import { resultBlocksOf } from '../scene-adapter';
import type { OfferView } from '../state';
import { ui } from '../strings';
import { cx, ExternalLink, MentionText, safeHref } from './common';
import { PriceTag } from './Demo';
import { Icon } from './icons';

export interface ResultPanelProps {
  client: ClientConfig;
  estimate: PublicEstimate | null;
  sections: ResultSection[];
  offers: OfferView[];
  mentions: { underPrice: Mention[]; result: Mention[] };
  /** False while the client asks for the contact details before showing the result. */
  visible: boolean;
  /** Offers cannot be changed once the request is sent. */
  locked: boolean;
  /** Demonstration: label of every price (« prix d'exemple »). */
  priceLabel?: string | undefined;
  /** Brings the visitor to the contact form; absent once the request is sent. */
  onContact?: (() => void) | undefined;
  onChooseOffer: (offer: OfferView) => void;
}

function Mentions({ items, class: className }: { items: Mention[]; class?: string }): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <div class={cx('mentions', className)}>
      {items.map((mention) => (
        <p key={mention.id} class="mentions__item">
          <MentionText mention={mention} />
        </p>
      ))}
    </div>
  );
}

function SourceLine({ source }: { source: Source | undefined }): JSX.Element | null {
  if (!source) return null;
  return (
    <p class="source">
      {ui.result.source}
      {' : '}
      {safeHref(source.url) ? <ExternalLink href={source.url}>{source.label}</ExternalLink> : source.label}
    </p>
  );
}

function Block({ title, icon, tone, tag, children }: { title: string; icon?: JSX.Element; tone?: string; tag?: JSX.Element; children: ComponentChildren }): JSX.Element {
  return (
    <section class={cx('block', tone && `block--${tone}`)}>
      <h3 class="block__title">
        {icon}
        <span>{title}</span>
        {tag}
      </h3>
      {children}
    </section>
  );
}

function PriceRange({
  estimate,
  mentions,
  onContact,
  contactLabel,
  priceLabel,
}: {
  estimate: PublicEstimate;
  mentions: Mention[];
  onContact?: (() => void) | undefined;
  contactLabel: string;
  priceLabel?: string | undefined;
}): JSX.Element {
  const quoteOnly = estimate.status === 'quote-only';
  const low = formatEuro(estimate.range.lowTTC);
  const high = formatEuro(estimate.range.highTTC);
  return (
    <section class="price" aria-labelledby="e3d-price-label">
      <p class="price__label" id="e3d-price-label">
        {ui.result.priceLabel}
        <PriceTag label={priceLabel} />
      </p>
      {/* The visible figures are hidden from screen readers: the live region below says them in a sentence. */}
      <p class="price__range" aria-hidden="true" data-testid="price-range">
        {quoteOnly ? (
          ui.result.quoteOnly
        ) : (
          <>
            <span class="price__amount">{low}</span>
            <span class="price__to"> à </span>
            <span class="price__amount">{high}</span>
          </>
        )}
      </p>
      <p class="sr-only" aria-live="polite" aria-atomic="true">
        {quoteOnly ? ui.result.quoteOnlySpoken : ui.result.rangeSpoken(low, high)}
      </p>
      {quoteOnly ? null : <p class="price__basis">{ui.result.rangeBasis(estimate.range.lowPct, estimate.range.highPct)}</p>}
      {onContact ? (
        <button class="button button--inverse price__cta" type="button" onClick={onContact}>
          <span>{contactLabel}</span>
          <Icon name="arrow-right" size={18} />
        </button>
      ) : null}
      <Mentions items={mentions} class="mentions--price" />
    </section>
  );
}

/* ------------------------------------------------------------ immobilier */

/** Relative effect for display: `0.052` -> « +5,2 % » ; under 0.5 % in absolute value, « effet négligeable ». */
export function formatEffect(effect: number): string {
  if (Math.abs(effect) < 0.005) return ui.valuation.effectNegligible;
  const text = formatPercent(Math.abs(effect));
  return `${effect > 0 ? '+' : '−'}${text}`;
}

/** Price block of a property value: range without VAT, price per m² and confidence, or a visit. */
function ValuationPrice({
  estimate,
  valuation,
  mentions,
  onContact,
  contactLabel,
  priceLabel,
}: {
  estimate: PublicEstimate;
  valuation: PropertyValuation;
  mentions: Mention[];
  onContact?: (() => void) | undefined;
  contactLabel: string;
  priceLabel?: string | undefined;
}): JSX.Element {
  const priced = valuation.outcome === 'value' && estimate.status !== 'quote-only';
  const low = formatEuro(estimate.range.lowTTC);
  const high = formatEuro(estimate.range.highTTC);
  return (
    <section class="price" aria-labelledby="e3d-price-label">
      <p class="price__label" id="e3d-price-label">
        {ui.valuation.priceLabel}
        <PriceTag label={priceLabel} />
      </p>
      <p class="price__range" aria-hidden="true" data-testid="price-range">
        {priced ? (
          <>
            <span class="price__amount">{low}</span>
            <span class="price__to"> à </span>
            <span class="price__amount">{high}</span>
          </>
        ) : (
          ui.valuation.visitNeeded
        )}
      </p>
      <p class="sr-only" aria-live="polite" aria-atomic="true">
        {priced ? ui.valuation.rangeSpoken(low, high) : ui.valuation.visitNeededSpoken}
      </p>
      {priced && valuation.perSqm ? <p class="price__basis">{ui.valuation.perSqm(formatEuro(valuation.perSqm.central))}</p> : null}
      {priced && valuation.confidence ? (
        <p class={cx('confidence', `confidence--${valuation.confidence}`)} data-testid="confidence">
          <span class="confidence__label">
            {ui.valuation.confidence} : <strong>{ui.valuation.confidenceLevels[valuation.confidence]}</strong>
          </span>
          <span class="confidence__help">{ui.valuation.confidenceHelp[valuation.confidence]}</span>
        </p>
      ) : null}
      {onContact ? (
        <button class="button button--inverse price__cta" type="button" onClick={onContact}>
          <span>{contactLabel}</span>
          <Icon name="arrow-right" size={18} />
        </button>
      ) : null}
      <Mentions items={mentions} class="mentions--price" />
    </section>
  );
}

/** Aggregated comparable sales of the sector: count, period, quartiles, trend. Never a single sale. */
function ValuationMarket({ valuation, mentions }: { valuation: PropertyValuation; mentions: Mention[] }): JSX.Element | null {
  const market = valuation.market;
  if (!market) return null;
  const { perSqm, period, trend } = market;
  const updated = valuation.adjustments.some((adjustment) => adjustment.id === 'remise-a-date');
  return (
    <Block title={ui.valuation.market} icon={<Icon name="file" size={18} />}>
      <dl class="facts" data-testid="valuation-market">
        {valuation.sector ? (
          <div class="facts__row">
            <dt>{ui.valuation.sector}</dt>
            <dd>{valuation.sector.label}</dd>
          </div>
        ) : null}
        <div class="facts__row">
          <dt>{ui.valuation.sales}</dt>
          <dd>{ui.valuation.salesValue(market.sales, valuation.propertyType)}</dd>
        </div>
        <div class="facts__row">
          <dt>{ui.valuation.period}</dt>
          <dd>{ui.valuation.periodValue(formatDateFr(period.from), formatDateFr(period.to))}</dd>
        </div>
        <div class="facts__row">
          <dt>{ui.valuation.salesPerSqm}</dt>
          <dd>{ui.valuation.salesPerSqmValue(formatEuro(perSqm.p25), formatEuro(perSqm.p50), formatEuro(perSqm.p75))}</dd>
        </div>
        {trend ? (
          <div class="facts__row">
            <dt>{ui.valuation.trend}</dt>
            <dd>{ui.valuation.trendValue(formatEffect(trend.change), trend.fromYear, trend.toYear)}</dd>
          </div>
        ) : null}
      </dl>
      {updated ? null : <p class="block__note">{ui.valuation.notUpdated}</p>}
      <Mentions items={mentions} />
    </Block>
  );
}

/** From the sector median to the estimated price per m²: each adjustment with its effect and its source. */
function ValuationAdjustments({ valuation }: { valuation: PropertyValuation }): JSX.Element | null {
  const market = valuation.market;
  if (!market || !valuation.perSqm) return null;
  const surface = formatArea(market.reference.surface);
  const reference =
    valuation.propertyType === 'maison' && market.reference.land !== undefined
      ? ui.valuation.referenceHouse(surface, formatArea(market.reference.land))
      : surface;
  return (
    <Block title={ui.valuation.adjustments}>
      <ul class="calc" data-testid="valuation-adjustments">
        <li class="calc__row">
          <div class="calc__main">
            <span class="calc__label">{ui.valuation.start}</span>
            <span class="calc__value">{formatEuro(market.basePerSqm)}</span>
          </div>
          <p class="calc__detail">{ui.valuation.startValue(formatEuro(market.basePerSqm), reference)}</p>
        </li>
        {valuation.adjustments.map((adjustment) => (
          <li key={adjustment.id} class="calc__row">
            <div class="calc__main">
              <span class="calc__label">{adjustment.label}</span>
              <span class="calc__value">{formatEffect(adjustment.effect)}</span>
            </div>
            <p class="calc__detail">
              {ui.result.source} : {adjustment.origin === 'dvf' ? ui.valuation.dvf : null}
              {adjustment.origin === 'dvf' ? null : safeHref(adjustment.source.url) ? (
                <ExternalLink href={adjustment.source.url}>{adjustment.source.label}</ExternalLink>
              ) : (
                adjustment.source.label
              )}
            </p>
          </li>
        ))}
        <li class="calc__row calc__row--total">
          <div class="calc__main">
            <span class="calc__label">{ui.valuation.estimatedPerSqm}</span>
            <span class="calc__value">{formatEuro(valuation.perSqm.central)}</span>
          </div>
        </li>
      </ul>
      {valuation.adjustments.length === 0 ? <p class="block__note">{ui.valuation.noAdjustment}</p> : null}
    </Block>
  );
}

/** Offer of a visit by an adviser, with the link to the agency fee schedule. */
function ValuationVisit({ client, mentions, onContact }: { client: ClientConfig; mentions: Mention[]; onContact?: (() => void) | undefined }): JSX.Element {
  return (
    <Block title={ui.valuation.visit} icon={<Icon name="calendar" size={18} />}>
      <p class="block__text">{ui.valuation.visitText(client.brand.name)}</p>
      {onContact ? (
        <button class="button button--secondary" type="button" onClick={onContact}>
          <span>{ui.valuation.visitCta}</span>
          <Icon name="arrow-right" size={18} />
        </button>
      ) : null}
      <Mentions items={mentions} />
    </Block>
  );
}

function LineRow({ line }: { line: EstimateLine }): JSX.Element {
  const shown = detailRow({ ht: line.totalHT, ttc: line.totalTTC });
  return (
    <li class="lines__row">
      <div class="lines__main">
        <span class="lines__label">{line.label}</span>
        {line.unpriced ? (
          <span class="lines__amount lines__amount--quote">{ui.result.unpriced}</span>
        ) : (
          <span class="lines__amount">
            {formatDetailEuro(shown.ttc)} <abbr title="toutes taxes comprises">{ui.result.ttc}</abbr>
          </span>
        )}
      </div>
      <p class="lines__detail">
        <span>{formatQuantity(line.quantity, line.unit === 'u' ? '' : line.unit).trim()}</span>
        {line.detail ? <span class="lines__wrap">{line.detail}</span> : null}
      </p>
      {line.unpriced ? null : (
        <p class="lines__detail">
          <span>
            <abbr title="hors taxes">{ui.result.ht}</abbr> {formatDetailEuro(shown.ht)}
          </span>
          <span>
            {ui.result.vat} {formatPercent(line.vatRate)} : {formatDetailEuro(shown.vat)}
          </span>
        </p>
      )}
    </li>
  );
}

function Breakdown({ estimate, vatNotices, priceLabel }: { estimate: PublicEstimate; vatNotices: Notice[]; priceLabel?: string | undefined }): JSX.Element {
  const totals = detailTotals(estimate.totals);
  return (
    <Block title={ui.result.breakdown} tag={priceLabel ? <PriceTag label={priceLabel} /> : undefined}>
      <ul class="lines">
        {estimate.lines.map((line) => (
          <LineRow key={line.id} line={line} />
        ))}
      </ul>
      <dl class="totals">
        <div class="totals__row">
          <dt>
            {ui.result.total} <abbr title="hors taxes">{ui.result.ht}</abbr>
          </dt>
          <dd>{formatDetailEuro(totals.ht)}</dd>
        </div>
        {totals.byVatRate.map((entry) => (
          <div key={entry.rate} class="totals__row">
            <dt>
              {ui.result.vat} {formatPercent(entry.rate)}
            </dt>
            <dd>{formatDetailEuro(entry.vat)}</dd>
          </div>
        ))}
        <div class="totals__row totals__row--strong">
          <dt>
            {ui.result.total} <abbr title="toutes taxes comprises">{ui.result.ttc}</abbr>
          </dt>
          <dd>{formatDetailEuro(totals.ttc)}</dd>
        </div>
      </dl>
      <p class="block__note">{ui.result.totalNote}</p>
      {vatNotices.map((notice) => (
        <p key={notice.code} class="block__note">
          {notice.text}
        </p>
      ))}
    </Block>
  );
}

function Offers({
  offers,
  locked,
  onChoose,
  priceLabel,
}: {
  offers: OfferView[];
  locked: boolean;
  onChoose: (offer: OfferView) => void;
  priceLabel?: string | undefined;
}): JSX.Element {
  return (
    <fieldset class="block offers" disabled={locked}>
      <legend class="block__title">
        {ui.result.offers}
        <PriceTag label={priceLabel} />
      </legend>
      <p class="block__hint">{ui.result.offersHint}</p>
      <div class="offers__grid">
        {offers.map((offer) => (
          <label key={offer.tier} class={cx('offer', offer.selected && 'is-selected')}>
            <input
              class="offer__input"
              type="radio"
              name="e3d-offer"
              value={offer.tier}
              checked={offer.selected}
              onChange={() => onChoose(offer)}
            />
            <span class="offer__name">{offer.label}</span>
            {offer.optionLabel !== offer.label ? <span class="offer__option">{offer.optionLabel}</span> : null}
            {offer.status === 'quote-only' ? (
              <span class="offer__price">{ui.result.offerQuoteOnly}</span>
            ) : (
              <span class="offer__price">
                <span>{formatEuro(offer.range.lowTTC)}</span>
                <span class="offer__to"> à {formatEuro(offer.range.highTTC)}</span>
              </span>
            )}
            <span class="offer__state" aria-hidden={offer.selected ? undefined : 'true'}>
              {offer.selected ? (
                <>
                  <Icon name="check" size={14} />
                  {ui.result.offerSelected}
                </>
              ) : (
                ui.result.offerPick
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NoticeItem({ notice }: { notice: Notice }): JSX.Element {
  return (
    <div class={cx('notice-item', `notice-item--${notice.severity}`)}>
      {notice.title ? <p class="notice-item__title">{notice.title}</p> : null}
      <p class="notice-item__text">{notice.text}</p>
      <SourceLine source={notice.source} />
    </div>
  );
}

function Separate({ items, mentions }: { items: SeparateItem[]; mentions: Mention[] }): JSX.Element {
  return (
    <Block title={ui.result.separate} icon={<Icon name="plus" size={18} />}>
      {items.map((item) => (
        <div key={item.id} class="separate">
          <div class="separate__main">
            <span class="separate__label">{item.label}</span>
            <span class="separate__amount">{item.amount === null ? ui.result.separateUnknown : formatEuro(item.amount)}</span>
          </div>
          {item.assumptions.length > 0 ? (
            <details class="disclosure">
              <summary>{ui.result.assumptions}</summary>
              <ul class="disclosure__list">
                {item.assumptions.map((assumption) => (
                  <li key={assumption}>{assumption}</li>
                ))}
              </ul>
            </details>
          ) : null}
          <SourceLine source={item.source} />
        </div>
      ))}
      <Mentions items={mentions} />
    </Block>
  );
}

function Section(props: ResultPanelProps & { section: ResultSection; estimate: PublicEstimate; flagged: (flag: string) => Mention[] }): JSX.Element | null {
  const { section, estimate, client } = props;
  switch (section.kind) {
    case 'price-range':
      if (estimate.valuation) {
        return (
          <ValuationPrice
            estimate={estimate}
            valuation={estimate.valuation}
            mentions={props.mentions.underPrice}
            onContact={props.onContact}
            contactLabel={contactTexts(client).toContact}
            priceLabel={props.priceLabel}
          />
        );
      }
      return (
        <PriceRange
          estimate={estimate}
          mentions={props.mentions.underPrice}
          onContact={props.onContact}
          contactLabel={contactTexts(client).toContact}
          priceLabel={props.priceLabel}
        />
      );
    case 'breakdown':
      return <Breakdown estimate={estimate} vatNotices={section.vatNotices} priceLabel={props.priceLabel} />;
    case 'offers':
      return props.offers.length > 0 ? <Offers offers={props.offers} locked={props.locked} onChoose={props.onChooseOffer} priceLabel={props.priceLabel} /> : null;
    case 'urbanism':
      return (
        <Block title={ui.result.urbanism} icon={<Icon name="file" size={18} />} tone="warning">
          {section.notices.map((notice) => (
            <NoticeItem key={notice.code} notice={notice} />
          ))}
          <Mentions items={props.flagged('urbanisme')} />
        </Block>
      );
    case 'separate':
      return <Separate items={section.items} mentions={section.items.some((item) => item.kind === 'taxe-amenagement') ? props.flagged('taxe-amenagement') : []} />;
    case 'notices':
      return (
        <Block title={ui.result.notices} icon={<Icon name="info" size={18} />}>
          {section.notices.map((notice) => (
            <NoticeItem key={notice.code} notice={notice} />
          ))}
        </Block>
      );
    case 'lead-time':
      return (
        <Block title={ui.result.leadTime} icon={<Icon name="clock" size={18} />}>
          <p class="block__text">{section.text}</p>
        </Block>
      );
    // Blocks of the energy family: brought by the trade (ui/src/trades), absent from the other builds.
    case 'sizing': {
      const Sizing = resultBlocksOf(estimate.trade)?.sizing;
      return Sizing ? <Sizing energy={section.energy} /> : null;
    }
    case 'aids': {
      const Aids = resultBlocksOf(estimate.trade)?.aids;
      return Aids ? <Aids energy={section.energy} mentions={props.flagged('aides-datees')} /> : null;
    }
    case 'savings': {
      const Savings = resultBlocksOf(estimate.trade)?.savings;
      return Savings ? <Savings energy={section.energy} /> : null;
    }
    case 'valuation-market':
      return estimate.valuation ? <ValuationMarket valuation={estimate.valuation} mentions={props.flagged('dvf')} /> : null;
    case 'valuation-adjustments':
      return estimate.valuation ? <ValuationAdjustments valuation={estimate.valuation} /> : null;
    case 'valuation-visit':
      return <ValuationVisit client={client} mentions={props.flagged('honoraires-immo')} onContact={props.onContact} />;
    case 'booking': {
      const href = safeHref(section.url);
      if (!href) return null;
      return (
        <Block title={ui.result.booking} icon={<Icon name="calendar" size={18} />}>
          <p class="block__text">{ui.result.bookingText(client.brand.name)}</p>
          <a class="button button--secondary" href={href} target="_blank" rel="noopener noreferrer">
            <span>{ui.result.booking}</span>
            <span class="sr-only"> {ui.result.newTab}</span>
          </a>
        </Block>
      );
    }
  }
}

export function ResultPanel(props: ResultPanelProps): JSX.Element {
  const { client, estimate, sections, visible, mentions } = props;
  if (!visible) {
    return (
      <div class="result result--gated">
        <p class="result__lead">{ui.result.gated}</p>
        <p class="block__text">{contactTexts(client).gatedText}</p>
      </div>
    );
  }
  if (!estimate) {
    return (
      <div class="result">
        <p class="notice notice--danger" role="alert">
          <Icon name="alert" size={18} />
          <span>{ui.result.unavailable}</span>
        </p>
      </div>
    );
  }

  // A mention tied to a block (urbanism, taxe d'aménagement) is shown inside it; the others, and
  // those whose block is absent, are listed at the end: no mandatory mention is ever dropped.
  const placed = new Set<string>();
  const kinds = new Set(sections.map((section) => section.kind));
  const hasTax = sections.some((section) => section.kind === 'separate' && section.items.some((item) => item.kind === 'taxe-amenagement'));
  const flagged = (flag: string): Mention[] => {
    const found = mentions.result.filter((mention) => mention.flag === flag);
    for (const mention of found) placed.add(mention.id);
    return found;
  };
  if (kinds.has('urbanism')) flagged('urbanisme');
  if (hasTax) flagged('taxe-amenagement');
  if (kinds.has('aids')) flagged('aides-datees');
  if (kinds.has('valuation-market')) flagged('dvf');
  if (kinds.has('valuation-visit')) flagged('honoraires-immo');
  const remaining = mentions.result.filter((mention) => !placed.has(mention.id));
  const hidePrice = client.flags.hidePrice;

  return (
    <div class="result">
      {hidePrice ? (
        <section class="price price--hidden">
          <p class="result__lead">{ui.result.hiddenPrice}</p>
          <p class="block__text">{ui.result.hiddenPriceText(client.brand.name)}</p>
        </section>
      ) : null}
      {sections.map((section, index) => (
        <Section key={`${section.kind}-${index}`} {...props} section={section} estimate={estimate} flagged={flagged} />
      ))}
      {/* With hidden prices the under-price mention has no price block: it is still displayed. */}
      {hidePrice || !kinds.has('price-range') ? <Mentions items={mentions.underPrice} /> : null}
      <Mentions items={remaining} />
    </div>
  );
}
