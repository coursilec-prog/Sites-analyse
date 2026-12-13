/** Header, share button and footer: brand of the client, legal links, nothing else. */
import { formatDateFr } from '@e3d/core';
import type { ClientConfig, TradeTemplate } from '@e3d/core';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ui } from '../strings';
import { ExternalLink, safeHref } from './common';
import { Icon } from './icons';

/** A same-origin image path, or undefined: the content policy of the page refuses anything else. */
export function safeImageSrc(src: string | undefined): string | undefined {
  const value = src?.trim() ?? '';
  return /^(?:\/(?!\/)|\.{1,2}\/)?[A-Za-z0-9_\-./%]+$/.test(value) && !value.includes('..') ? value : undefined;
}

type ShareState = { status: 'idle' } | { status: 'copied' } | { status: 'manual'; link: string };

export interface ShareButtonProps {
  /** Builds the link at click time: the address bar is never rewritten. */
  getLink: () => string;
  label?: string;
  variant?: 'ghost' | 'secondary';
}

export function ShareButton({ getLink, label = ui.header.share, variant = 'ghost' }: ShareButtonProps): JSX.Element {
  const [state, setState] = useState<ShareState>({ status: 'idle' });
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.status === 'copied') {
      const timer = setTimeout(() => setState({ status: 'idle' }), 2500);
      return () => clearTimeout(timer);
    }
    if (state.status === 'manual') {
      field.current?.focus();
      field.current?.select();
    }
    return undefined;
  }, [state]);

  const copy = async (): Promise<void> => {
    const link = getLink();
    try {
      await navigator.clipboard.writeText(link);
      setState({ status: 'copied' });
    } catch {
      // Clipboard refused (permissions, embedded page): the link is shown to be copied by hand.
      setState({ status: 'manual', link });
    }
  };

  return (
    <span class="share">
      <button class={`button button--${variant} button--small`} type="button" onClick={() => void copy()} title={ui.header.shareHint} data-testid="share">
        <Icon name={state.status === 'copied' ? 'check' : 'link'} size={18} />
        <span>{state.status === 'copied' ? ui.header.shareDone : label}</span>
      </button>
      <span class="sr-only" role="status">
        {state.status === 'copied' ? ui.header.shareDone : ''}
      </span>
      {state.status === 'manual' ? (
        <span class="share__manual">
          <label class="share__hint" for="e3d-share-link">
            {ui.header.shareManual}
          </label>
          <input class="input" id="e3d-share-link" ref={field} type="text" readOnly value={state.link} onFocus={(event) => event.currentTarget.select()} />
          <button class="icon-button" type="button" onClick={() => setState({ status: 'idle' })} aria-label={ui.header.shareClose}>
            <Icon name="close" size={18} />
          </button>
        </span>
      ) : null}
    </span>
  );
}

export interface HeaderProps {
  client: ClientConfig;
  template: TradeTemplate;
  /** Absent: no share button (prospect demonstration). */
  getShareLink?: (() => string) | undefined;
  presentation: boolean;
  /** Absent: no presentation button (embedded page, prospect demonstration). */
  onTogglePresentation?: (() => void) | undefined;
}

export function Header({ client, template, getShareLink, presentation, onTogglePresentation }: HeaderProps): JSX.Element {
  const logo = safeImageSrc(client.brand.logo?.src);
  const phone = client.contact.phone?.trim();
  const tel = phone ? safeHref(`tel:${phone.replace(/[^\d+]/g, '')}`) : undefined;
  return (
    <header class="header">
      <div class="header__brand">
        {/* Without a logo, the name alone: no badge that would pass for a logo the company does not have. */}
        {logo ? <img class="header__logo" src={logo} alt={client.brand.logo?.alt ?? client.brand.name} /> : null}
        <div class="header__text">
          <p class="header__name">{client.brand.name}</p>
          <h1 class="header__title">{ui.app.title(template.label)}</h1>
        </div>
      </div>
      <div class="header__actions">
        {tel && !presentation ? (
          <a class="button button--ghost button--small header__phone" href={tel} aria-label={ui.header.call(phone ?? '')}>
            <Icon name="phone" size={18} />
            <span>{phone}</span>
          </a>
        ) : null}
        {getShareLink ? <ShareButton getLink={getShareLink} /> : null}
        {onTogglePresentation ? (
          <button class="button button--ghost button--small header__presentation" type="button" onClick={onTogglePresentation} aria-pressed={presentation}>
            <Icon name={presentation ? 'close' : 'expand'} size={18} />
            <span>{presentation ? ui.header.presentationExit : ui.header.presentation}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function Footer({ client }: { client: ClientConfig }): JSX.Element {
  const { legal, brand } = client;
  const facts: string[] = [brand.legalName, ui.footer.siret(legal.siret)];
  if (legal.insurance) {
    facts.push(
      [ui.footer.insurance(legal.insurance.insurer), legal.insurance.policy ? ui.footer.policy(legal.insurance.policy) : '', legal.insurance.area ?? '']
        .filter(Boolean)
        .join(', '),
    );
  }
  if (legal.rge && legal.rge.domains.length > 0) {
    facts.push([ui.footer.rge(legal.rge.domains.join(', ')), legal.rge.validUntil ? ui.footer.rgeUntil(formatDateFr(legal.rge.validUntil)) : ''].filter(Boolean).join(', '));
  }
  if (legal.labels && legal.labels.length > 0) facts.push(`${ui.footer.labels} : ${legal.labels.join(', ')}`);
  return (
    <footer class="footer">
      <nav class="footer__links" aria-label={ui.footer.nav}>
        <ExternalLink href={legal.legalNoticeUrl}>{ui.footer.legalNotice}</ExternalLink>
        <ExternalLink href={legal.privacyPolicyUrl}>{ui.footer.privacy}</ExternalLink>
      </nav>
      <p class="footer__facts">
        {facts.map((fact, index) => (
          <span key={fact}>
            {index > 0 ? <span aria-hidden="true"> · </span> : null}
            {fact}
          </span>
        ))}
      </p>
      {brand.poweredBy ? <p class="footer__powered">{ui.footer.poweredBy}</p> : null}
    </footer>
  );
}
