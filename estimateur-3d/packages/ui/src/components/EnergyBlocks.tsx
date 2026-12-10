/**
 * Blocks of the energy trades: recommended power, estimated aids with the net cost, savings.
 * Every figure comes from the engine (`estimate.energy`); every aid amount is shown next to the
 * dated mention of its schedule, never as granted, and the net cost only when it is positive.
 */
import { formatEuro, frEnergie } from '@e3d/core';
import type { AidEstimate, EnergyOutcome, Source } from '@e3d/core';
import type { Mention } from '@e3d/legal';
import type { ComponentChildren, JSX } from 'preact';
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
      <EnergyBlock title={t.sizing.heatingLabel} icon={<Icon name="info" size={18} />}>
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
    <EnergyBlock title={t.aids.title} icon={<Icon name="file" size={18} />}>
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
            <p class="block__text">{t.savings.payback(payback.low, payback.high, paybackBasis.kind, paybackBasis.partial)}</p>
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
