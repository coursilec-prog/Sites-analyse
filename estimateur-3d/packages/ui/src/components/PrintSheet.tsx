/**
 * Printable summary. Hidden on screen, it is the only thing printed once the result is
 * displayed: the browser turns it into paper or into a PDF, no PDF library is shipped.
 */
import { formatDateFr, formatEuro, formatPercent, formatQuantity } from '@e3d/core';
import type { ClientConfig, PublicEstimate, TradeTemplate } from '@e3d/core';
import { PDF_TITLE } from '@e3d/legal';
import type { Mention } from '@e3d/legal';
import type { JSX } from 'preact';
import type { ResultSection } from '../model';
import { ui } from '../strings';
import { MentionText } from './common';

export interface PrintSheetProps {
  template: TradeTemplate;
  client: ClientConfig;
  estimate: PublicEstimate;
  sections: ResultSection[];
  /** Answers of the visitor, as label and value. Never the contact details. */
  summary: { label: string; value: string }[];
  mentions: Mention[];
  /** Picture of the 3D view (object URL or data URL), if one could be taken. */
  image: string | null;
  reference: string | null;
  date: Date;
}

export function PrintSheet(props: PrintSheetProps): JSX.Element {
  const { template, client, estimate, sections, summary, mentions, image, reference, date } = props;
  const has = (kind: ResultSection['kind']): boolean => sections.some((section) => section.kind === kind);
  const notices = sections.flatMap((section) => (section.kind === 'urbanism' || section.kind === 'notices' ? section.notices : section.kind === 'breakdown' ? section.vatNotices : []));
  const separate = sections.flatMap((section) => (section.kind === 'separate' ? section.items : []));
  const leadTime = sections.find((section) => section.kind === 'lead-time');
  const quoteOnly = estimate.status === 'quote-only';
  return (
    <article class="print-sheet">
      <header class="print-sheet__header">
        <div>
          <p class="print-sheet__brand">{client.brand.name}</p>
          <p class="print-sheet__meta">
            {client.brand.legalName} · {ui.footer.siret(client.legal.siret)}
          </p>
        </div>
        <div class="print-sheet__ids">
          <p>{ui.print.date(formatDateFr(date))}</p>
          {reference ? <p>{ui.print.reference(reference)}</p> : null}
        </div>
      </header>
      <h1 class="print-sheet__title">
        {PDF_TITLE} : {template.label}
      </h1>

      {has('price-range') ? (
        <section class="print-sheet__price">
          <p class="print-sheet__label">{ui.result.priceLabel}</p>
          <p class="print-sheet__range">
            {quoteOnly ? ui.result.quoteOnly : ui.result.range(formatEuro(estimate.range.lowTTC), formatEuro(estimate.range.highTTC))}
          </p>
          {quoteOnly ? null : <p class="print-sheet__small">{ui.result.rangeBasis(estimate.range.lowPct, estimate.range.highPct)}</p>}
        </section>
      ) : null}

      <div class="print-sheet__columns">
        {image ? (
          <section>
            <h2>{ui.print.view}</h2>
            <img class="print-sheet__image" src={image} alt="" />
          </section>
        ) : null}
        <section>
          <h2>{ui.print.configuration}</h2>
          <dl class="print-sheet__summary">
            {summary.map((entry) => (
              <div key={entry.label}>
                <dt>{entry.label}</dt>
                <dd>{entry.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {has('breakdown') ? (
        <section>
          <h2>{ui.result.breakdown}</h2>
          <table class="print-sheet__table">
            <thead>
              <tr>
                <th scope="col">{ui.result.item}</th>
                <th scope="col">{ui.result.ht}</th>
                <th scope="col">{ui.result.vat}</th>
                <th scope="col">{ui.result.ttc}</th>
              </tr>
            </thead>
            <tbody>
              {estimate.lines.map((line) => (
                <tr key={line.id}>
                  <th scope="row">
                    {line.label}
                    <span class="print-sheet__small">
                      {' '}
                      ({[formatQuantity(line.quantity, line.unit === 'u' ? '' : line.unit).trim(), line.detail].filter(Boolean).join(', ')})
                    </span>
                  </th>
                  {line.unpriced ? (
                    <td colSpan={3}>{ui.result.unpriced}</td>
                  ) : (
                    <>
                      <td>{formatEuro(line.totalHT, { decimals: 2 })}</td>
                      <td>
                        {formatEuro(line.totalVAT, { decimals: 2 })} ({formatPercent(line.vatRate)})
                      </td>
                      <td>{formatEuro(line.totalTTC, { decimals: 2 })}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{ui.result.total}</th>
                <td>{formatEuro(estimate.totals.ht, { decimals: 2 })}</td>
                <td>{formatEuro(estimate.totals.vat, { decimals: 2 })}</td>
                <td>{formatEuro(estimate.totals.ttc, { decimals: 2 })}</td>
              </tr>
            </tfoot>
          </table>
          <p class="print-sheet__small">{ui.result.totalNote}</p>
        </section>
      ) : null}

      {separate.length > 0 ? (
        <section>
          <h2>{ui.result.separate}</h2>
          {separate.map((item) => (
            <div key={item.id}>
              <p>
                {item.label} : <strong>{item.amount === null ? ui.result.separateUnknown : formatEuro(item.amount)}</strong>
              </p>
              {item.assumptions.length > 0 ? <p class="print-sheet__small">{item.assumptions.join(' ')}</p> : null}
            </div>
          ))}
        </section>
      ) : null}

      {notices.length > 0 || leadTime ? (
        <section>
          <h2>{ui.result.notices}</h2>
          <ul class="print-sheet__notices">
            {notices.map((notice) => (
              <li key={notice.code}>
                {notice.title ? <strong>{notice.title}. </strong> : null}
                {notice.text}
                {notice.source ? <span class="print-sheet__small"> ({ui.result.source} : {notice.source.label})</span> : null}
              </li>
            ))}
            {leadTime && leadTime.kind === 'lead-time' ? <li>{leadTime.text}</li> : null}
          </ul>
        </section>
      ) : null}

      <footer class="print-sheet__footer">
        {mentions.map((mention) => (
          <p key={mention.id}>
            <MentionText mention={mention} />
          </p>
        ))}
        <p>
          {client.brand.legalName} · {ui.footer.siret(client.legal.siret)} · {client.contact.email}
          {client.contact.phone ? ` · ${client.contact.phone}` : ''}
        </p>
      </footer>
    </article>
  );
}
