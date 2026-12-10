/** Small shared pieces: class names, safe links, legal mentions. */
import type { Mention } from '@e3d/legal';
import type { JSX } from 'preact';
import { ui } from '../strings';

export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

/**
 * A link target taken from the configuration, or undefined when it is not a plain web,
 * mail or phone link. Configs are validated at build time: this is a second barrier.
 */
export function safeHref(url: string | undefined): string | undefined {
  const value = url?.trim() ?? '';
  return /^(?:https:\/\/|http:\/\/|mailto:|tel:|\/(?!\/))[^\s<>"']+$/i.test(value) ? value : undefined;
}

export function ExternalLink({ href, children }: { href: string | undefined; children: string }): JSX.Element {
  const target = safeHref(href);
  if (!target) return <span>{children}</span>;
  return (
    <a href={target} target="_blank" rel="noopener noreferrer">
      {children}
      <span class="sr-only"> {ui.result.newTab}</span>
    </a>
  );
}

/** A legal mention: plain text, a link as a whole, or a text followed by a labelled link. */
export function MentionText({ mention }: { mention: Mention }): JSX.Element {
  if (mention.href && !mention.linkLabel) return <ExternalLink href={mention.href}>{mention.text}</ExternalLink>;
  return (
    <>
      {mention.text}
      {mention.href && mention.linkLabel ? (
        <>
          {' '}
          <ExternalLink href={mention.href}>{mention.linkLabel}</ExternalLink>
        </>
      ) : null}
    </>
  );
}
