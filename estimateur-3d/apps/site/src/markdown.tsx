/**
 * The small Markdown subset of the drafts of `packages/legal` turned into Preact elements:
 * headings, paragraphs, bullet lists (two levels), numbered lists, bold, and the
 * « [À COMPLÉTER : …] » fields, highlighted. Text is never parsed as HTML.
 */
import type { ComponentChildren, JSX } from 'preact';

const OPEN_FIELD = /\[À COMPLÉTER[\s  ]*:[^\]]*\]/g;
const LINKABLE = /\bwww\.cnil\.fr\b/g;

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: { text: string; children: string[] }[] };

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: Extract<Block, { kind: 'list' }> | null = null;
  const flush = (): void => {
    if (paragraph.length > 0) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
    if (list) blocks.push(list);
    list = null;
  };
  for (const raw of source.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const bullet = /^(\s*)-\s+(.*)$/.exec(line);
    const numbered = /^\d+\.\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: 'heading', level: heading[1]!.length as 1 | 2 | 3, text: heading[2]! });
    } else if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (paragraph.length > 0 || (list && list.ordered !== ordered && !(bullet && bullet[1]!.length > 0))) flush();
      list ??= { kind: 'list', ordered, items: [] };
      if (bullet && bullet[1]!.length > 0 && list.items.length > 0) list.items[list.items.length - 1]!.children.push(bullet[2]!);
      else list.items.push({ text: bullet ? bullet[2]! : numbered![1]!, children: [] });
    } else if (list && /^\s+\S/.test(line) && list.items.length > 0) {
      const last = list.items[list.items.length - 1]!;
      last.text = `${last.text} ${line.trim()}`;
    } else {
      if (list) flush();
      paragraph.push(line.trim());
    }
  }
  flush();
  return blocks;
}

function links(text: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let last = 0;
  for (const match of text.matchAll(LINKABLE)) {
    out.push(text.slice(last, match.index));
    out.push(<a href={`https://${match[0]}`}>{match[0]}</a>);
    last = match.index + match[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function bold(text: string): ComponentChildren[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, index) => (index % 2 === 1 ? <strong>{links(part)}</strong> : links(part)));
}

/** Inline formatting. Open fields are wrapped in `<mark>` so that a draft shows what is missing. */
export function inline(text: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let last = 0;
  for (const match of text.matchAll(OPEN_FIELD)) {
    out.push(...bold(text.slice(last, match.index)));
    out.push(<mark class="todo">{match[0]}</mark>);
    last = match.index + match[0].length;
  }
  out.push(...bold(text.slice(last)));
  return out;
}

export function Markdown({ source, headingOffset = 0 }: { source: string; headingOffset?: number }): JSX.Element {
  return (
    <>
      {parseBlocks(source).map((block) => {
        if (block.kind === 'heading') {
          const level = Math.min(6, block.level + headingOffset);
          const Tag = `h${level}` as 'h1';
          return <Tag>{inline(block.text)}</Tag>;
        }
        if (block.kind === 'paragraph') return <p>{inline(block.text)}</p>;
        const items = block.items.map((item) => (
          <li>
            {inline(item.text)}
            {item.children.length > 0 ? (
              <ul>
                {item.children.map((child) => (
                  <li>{inline(child)}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ));
        return block.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
      })}
    </>
  );
}
