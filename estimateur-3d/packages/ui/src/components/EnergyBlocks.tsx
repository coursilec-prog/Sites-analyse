/**
 * Blocks of the energy trades: recommended power, estimated aids with the net cost, savings.
 * Every figure comes from the engine (`estimate.energy`); every aid amount is shown next to the
 * dated mention of its schedule, never as granted, and the net cost only when it is positive.
 */
import { formatEuro, frEnergie } from '@e3d/core';
import type { AidEstimate, EnergyOutcome, Source } from '@e3d/core';
import type { Mention } from '@e3d/legal';
import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { ResultBlocks } from '../trades/types';
import { cx, ExternalLink, MentionText, safeHref } from './common';
import { Icon } from './icons';

const t = frEnergie;

function Sources({ sources }: { sources: readonly (Source | null)[] }): JSX.Element | null {
  const list = sources.filter((source): source is Source => source !== null);
  if (list.length === 0) return null;
  return (
    <ul class="energy__sources">
      {list.map((source) => (
        <li key={source.label} class="source">
          {t.ui.source}
          {' : '}
          {safeHref(source.url) ? <ExternalLink href={source.url}>{source.label}</ExternalLink> : source.label}
        </li>
      ))}
    </ul>
  );
}

function Disclosure({ title, items }: { title: string; items: readonly string[] }): JSX.Element | null {
  if (items.length === 0) return null;
  return (
    <details class="disclosure">
      <summary>{title}</summary>
      <ul class="disclosure__list">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </details>
  );
}

function EnergyBlock({ title, icon, children }: { title: string; icon: JSX.Element; children: ComponentChildren }): JSX.Element {
  return (
    <section class="block block--energy">
      <h3 class="block__title">
        {icon}
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

export function SizingBlock({ energy }: { energy: EnergyOutcome }): JSX.Element {
  const { sizing } = energy;
  if (!sizing) {
    return (
      <EnergyBlock title={energy.sizingTitle ?? t.sizing.heatingLabel} icon={<Icon name="info" size={18} />}>
        <p class="block__text">{energy.sizingNote}</p>
      </EnergyBlock>
    );
  }
  return (
    <EnergyBlock title={sizing.label} icon={<Icon name="info" size={18} />}>
      <p class="energy__figure" data-testid="energy-sizing">
        {t.ui.sizingValue(sizing.value, sizing.unit)}
      </p>
      <p class="block__text">{t.ui.sizingRange(sizing.low, sizing.high, sizing.unit)}</p>
      <Disclosure title={t.ui.assumptions} items={sizing.assumptions} />
      <Sources sources={sizing.sources} />
    </EnergyBlock>
  );
}

function AidRow({ aid, excluded }: { aid: AidEstimate; excluded: boolean }): JSX.Element {
  const badge = aid.status === 'estimated' ? null : aid.status === 'not-eligible' ? t.ui.notEligible : t.ui.notComputed;
  return (
    <li class={cx('aid', `aid--${aid.status}`, excluded && 'aid--excluded')} data-aid={aid.id}>
      <div class="aid__main">
        <span class="aid__label">{aid.label}</span>
        <span class="aid__amount">{aid.amount !== null ? formatEuro(aid.amount) : badge}</span>
      </div>
      <p class="aid__text">{excluded ? t.aids.excluded(aid.label) : aid.text}</p>
      <Disclosure title={t.ui.conditions} items={aid.conditions} />
      <Sources sources={[aid.source]} />
    </li>
  );
}

/** Estimate split between estimated aids and the share left to pay, from the engine's figures. */
function Split({ total, low, high }: { total: number; low: number; high: number }): JSX.Element {
  const share = Math.round((total / (total + (low + high) / 2)) * 100);
  return (
    <figure class="split" aria-label={t.ui.split(total, low, high)}>
      <div class="split__bar" aria-hidden="true">
        <span class="split__aids" style={{ width: `${share}%` }} />
        <span class="split__net" style={{ width: `${100 - share}%` }} />
      </div>
      <figcaption class="split__legend" aria-hidden="true">
        <span class="split__key split__key--aids">{t.ui.splitAids}</span>
        <span class="split__key split__key--net">{t.ui.splitNet}</span>
      </figcaption>
    </figure>
  );
}

export function AidsBlock({ energy, mentions }: { energy: EnergyOutcome; mentions: Mention[] }): JSX.Element {
  const excluded = new Set(energy.excludedAidIds);
  return (
    <EnergyBlock title={energy.aidsTitle ?? t.aids.title} icon={<Icon name="file" size={18} />}>
      {energy.aids.length > 0 ? (
        <ul class="aids" data-testid="energy-aids">
          {energy.aids.map((aid) => (
            <AidRow key={aid.id} aid={aid} excluded={excluded.has(aid.id)} />
          ))}
        </ul>
      ) : null}
      {energy.aidsTotal !== null ? (
        <div class="aids__total">
          <span>{t.ui.aidsTotal}</span>
          <span class="aids__amount">{formatEuro(energy.aidsTotal)}</span>
        </div>
      ) : null}
      {energy.netCost && energy.aidsTotal !== null ? (
        <div class="net-cost" data-testid="energy-net-cost">
          <p class="net-cost__label">{t.ui.netCost}</p>
          <p class="net-cost__value">{t.ui.range(energy.netCost.low, energy.netCost.high)}</p>
          <Split total={energy.aidsTotal} low={energy.netCost.low} high={energy.netCost.high} />
        </div>
      ) : null}
      {energy.netCostNote ? <p class="block__text">{energy.netCostNote}</p> : null}
      {energy.aidNotes.map((note) => (
        <p key={note} class="notice notice--info">
          <Icon name="info" size={16} />
          <span>{note}</span>
        </p>
      ))}
      {mentions.length > 0 ? (
        <div class="mentions">
          {mentions.map((mention) => (
            <p key={mention.id} class="mentions__item">
              <MentionText mention={mention} />
            </p>
          ))}
        </div>
      ) : null}
    </EnergyBlock>
  );
}

/* ------------------------------------------------------------------ cumulative savings chart */

const CHART = { width: 320, height: 168, left: 46, right: 10, top: 10, bottom: 24 } as const;
const STEPS = [500, 1000, 2000, 2500, 5000, 10_000, 20_000, 25_000, 50_000];

/** Horizon: the payback range and a little beyond, 10 to 20 years. */
export function chartHorizon(paybackHigh: number): number {
  return Math.min(20, Math.max(10, Math.ceil((paybackHigh + 2) / 5) * 5));
}

/** Round tick step giving at most five intervals up to `max`. */
export function chartStep(max: number): number {
  return STEPS.find((step) => Math.ceil(max / step) <= 5) ?? Math.ceil(max / 5 / 10_000) * 10_000;
}

interface ChartProps {
  savings: { low: number; high: number };
  basis: NonNullable<EnergyOutcome['paybackBasis']>;
  payback: { low: number; high: number };
}

/**
 * Cumulative savings (a wedge between the low and high estimates) against the amount they pay
 * back (a band): the crossing is the payback range. Hover or keyboard: values year by year; the
 * same values are in the table below the chart.
 */
function SavingsChart({ savings, basis, payback }: ChartProps): JSX.Element {
  const [year, setYear] = useState<number | null>(null);
  const years = chartHorizon(payback.high);
  const top = Math.max(savings.high * years, basis.high);
  const step = chartStep(top);
  const max = Math.ceil(top / step) * step;
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const x = (value: number): number => CHART.left + (value / years) * plotW;
  const y = (value: number): number => CHART.top + plotH - (value / max) * plotH;
  const ticks: number[] = [];
  for (let value = 0; value <= max + 1e-6; value += step) ticks.push(value);
  const compact = max >= 10_000;
  const tickLabel = (value: number): string => (value === 0 ? '0' : compact ? t.ui.compactEuro(value) : formatEuro(value));
  const yearTicks = [0, 5, 10, 15, 20].filter((value) => value <= years);
  const basisLabel = t.ui.chartBasis(basis.kind);
  const summary = t.ui.chartSummary(years, savings.low * years, savings.high * years, basis.kind, basis.low, basis.high);

  const pick = (event: PointerEvent): void => {
    const target = event.currentTarget as SVGSVGElement;
    const box = target.getBoundingClientRect();
    if (box.width === 0) return;
    const local = ((event.clientX - box.left) / box.width) * CHART.width;
    setYear(Math.min(years, Math.max(1, Math.round(((local - CHART.left) / plotW) * years))));
  };
  const onKey = (event: KeyboardEvent): void => {
    const current = year ?? payback.low;
    const next =
      event.key === 'ArrowRight' ? current + 1 : event.key === 'ArrowLeft' ? current - 1 : event.key === 'Home' ? 1 : event.key === 'End' ? years : null;
    if (next === null) return;
    event.preventDefault();
    setYear(Math.min(years, Math.max(1, next)));
  };

  return (
    <figure class="savings-chart" data-testid="energy-savings-chart">
      <figcaption class="savings-chart__title">{t.ui.chartTitle(years)}</figcaption>
      <ul class="savings-chart__legend">
        <li class="savings-chart__key savings-chart__key--savings">{t.ui.chartSavings}</li>
        <li class="savings-chart__key savings-chart__key--basis">{basisLabel}</li>
      </ul>
      <div
        class="savings-chart__plot"
        role="group"
        tabIndex={0}
        aria-label={`${summary} ${t.ui.chartKeys}`}
        onKeyDown={onKey}
        onFocus={() => setYear((current) => current ?? Math.min(years, Math.max(1, payback.low)))}
        onBlur={() => setYear(null)}
      >
        <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} aria-hidden="true" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setYear(null)}>
          {ticks.map((value) => (
            <g key={value}>
              <line class="savings-chart__grid" x1={CHART.left} x2={CHART.width - CHART.right} y1={y(value)} y2={y(value)} />
              <text class="savings-chart__tick" x={CHART.left - 6} y={y(value)} text-anchor="end" dominant-baseline="middle">
                {tickLabel(value)}
              </text>
            </g>
          ))}
          {yearTicks.map((value) => (
            <text
              key={value}
              class="savings-chart__tick"
              x={x(value)}
              y={CHART.height - 6}
              text-anchor={value === 0 ? 'start' : value === years ? 'end' : 'middle'}
            >
              {value === 0 ? '0' : t.ui.chartYears(value)}
            </text>
          ))}
          <rect class="savings-chart__basis" x={x(0)} y={y(basis.high)} width={plotW} height={Math.max(1, y(basis.low) - y(basis.high))} />
          <polygon
            class="savings-chart__wedge"
            points={`${x(0)},${y(0)} ${x(years)},${y(savings.high * years)} ${x(years)},${y(savings.low * years)}`}
          />
          <polyline class="savings-chart__line" points={`${x(years)},${y(savings.high * years)} ${x(0)},${y(0)} ${x(years)},${y(savings.low * years)}`} />
          {year !== null ? (
            <g>
              <line class="savings-chart__cross" x1={x(year)} x2={x(year)} y1={CHART.top} y2={CHART.top + plotH} />
              <circle class="savings-chart__dot" cx={x(year)} cy={y(savings.high * year)} r={4} />
              <circle class="savings-chart__dot" cx={x(year)} cy={y(savings.low * year)} r={4} />
            </g>
          ) : null}
        </svg>
        {year !== null ? (
          <div
            class="savings-chart__tip"
            style={{ left: `${Math.min(78, Math.max(22, (x(year) / CHART.width) * 100))}%` }}
            aria-live="polite"
          >
            <span class="savings-chart__tip-year">{t.ui.chartYear(year)}</span>
            <strong>{t.ui.range(savings.low * year, savings.high * year)}</strong>
            <span>{t.ui.chartSavings}</span>
          </div>
        ) : null}
      </div>
      <p class="savings-chart__caveat">{t.ui.chartCaveat}</p>
      <details class="disclosure">
        <summary>{t.ui.chartTable}</summary>
        <table class="savings-chart__table">
          <caption>{`${basisLabel} : ${t.ui.range(basis.low, basis.high).toLowerCase()}`}</caption>
          <thead>
            <tr>
              <th scope="col">{t.ui.chartYearColumn}</th>
              <th scope="col">{t.ui.chartSavings}</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: years }, (_, index) => index + 1).map((value) => (
              <tr key={value}>
                <td>{value}</td>
                <td>{t.ui.range(savings.low * value, savings.high * value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function SavingsBlock({ energy }: { energy: EnergyOutcome }): JSX.Element {
  const { savings, payback, paybackBasis } = energy;
  return (
    <EnergyBlock title={t.savings.title} icon={<Icon name="clock" size={18} />}>
      {savings ? (
        <>
          <p class="energy__figure" data-testid="energy-savings">
            {t.savings.perYear(savings.low, savings.high)}
          </p>
          {payback && paybackBasis ? (
            <>
              <p class="block__text">{t.savings.payback(payback.low, payback.high, paybackBasis.kind, paybackBasis.partial)}</p>
              <SavingsChart savings={savings} basis={paybackBasis} payback={payback} />
            </>
          ) : null}
          <Disclosure title={t.ui.assumptions} items={savings.assumptions} />
          <Sources sources={savings.sources} />
        </>
      ) : (
        <p class="block__text">{energy.savingsNote}</p>
      )}
    </EnergyBlock>
  );
}

/** The blocks of the energy family, as the trades of that family declare them (`ui/src/trades`). */
export const ENERGY_BLOCKS: ResultBlocks = { sizing: SizingBlock, aids: AidsBlock, savings: SavingsBlock };
