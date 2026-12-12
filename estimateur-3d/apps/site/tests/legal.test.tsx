import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import siteConfig from '../site.config';
import { DRAFT_OFFER_NAME, documentPart, fieldLabel, fillFields, renderLegalDocuments } from '../src/legal';
import { Markdown, parseBlocks } from '../src/markdown';
import { euros } from '../src/text';
import { completedConfig } from './helpers';

describe('legal pages', () => {
  it('drop the notes written for the publisher and keep the document', () => {
    for (const doc of renderLegalDocuments(siteConfig, '10/12/2026')) {
      expect(doc.markdown.startsWith('# ')).toBe(true);
      expect(doc.markdown).not.toContain('BROUILLON');
      expect(doc.markdown).not.toContain('Points ouverts');
      expect(doc.markdown).not.toContain('{{');
    }
  });

  it('show the site host and the date in the notices', () => {
    const [mentions] = renderLegalDocuments(siteConfig, '10/12/2026');
    expect(mentions?.markdown).toMatch(/Site[\s\u00a0]:[\s\u00a0]www\.estimateur-3d\.example/);
    expect(mentions?.markdown).toContain('10/12/2026');
  });

  it('leave every identity field open while the configuration does not give it', () => {
    const docs = renderLegalDocuments(siteConfig, '10/12/2026');
    const mentions = docs.find((doc) => doc.id === 'mentions-legales')!;
    expect(mentions.openFields.map(fieldLabel)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('nom et prénom de l'),
        expect.stringContaining('nom de marque du produit'),
        expect.stringContaining('directeur de la publication'),
      ]),
    );
    expect(docs.every((doc) => doc.openFields.length > 0)).toBe(true);
  });

  it('fill every field from a completed configuration, by start of label or by exact label', () => {
    const config = completedConfig();
    // By exact label, apostrophes normalised: the drafts write this label with a straight apostrophe.
    config.legal.fields = Object.fromEntries(
      Object.entries(config.legal.fields).filter(([label]) => !label.includes('acceptation de la livraison')),
    );
    config.legal.fields['modalités et délai d’acceptation de la livraison'] = 'Modalités fictives.';
    config.legal.fields['tribunal compétent'] = 'Tribunal fictif.';
    const docs = renderLegalDocuments(config, '01/12/2026');
    for (const doc of docs) expect(doc.openFields, doc.id).toEqual([]);
    const cgv = docs.find((doc) => doc.id === 'cgv')!;
    expect(cgv.markdown).toContain('vendu par Dominique Fictif, entrepreneur individuel');
    expect(cgv.markdown).toContain(`${euros(90)} HT par heure`);
    expect(cgv.markdown).toContain('dans un délai de 60 jours après la livraison');
    expect(cgv.markdown).toContain('Tribunal fictif.');
    expect(cgv.markdown).toContain('Modalités fictives.');
    expect(docs.every((doc) => !doc.brandMismatch)).toBe(true);
  });

  it('report a draft that names another offer than the brand', () => {
    const docs = renderLegalDocuments(siteConfig, '10/12/2026');
    expect(siteConfig.brand.name).not.toBe(DRAFT_OFFER_NAME);
    expect(docs.filter((doc) => doc.brandMismatch).map((doc) => doc.id)).toEqual(['mentions-legales', 'cgv']);
  });

  it('keep a field whose configured value is itself to complete', () => {
    const text = 'Éditeur : [À COMPLÉTER : nom et prénom de l’éditeur, tels qu’inscrits au registre].';
    expect(fillFields(text, siteConfig)).toBe(text);
  });

  it('refuse a draft without the separator line', () => {
    expect(() => documentPart('# Titre\n\nTexte')).toThrow('---');
  });
});

describe('Markdown of the drafts', () => {
  it('reads headings, paragraphs, nested lists and numbered lists', () => {
    const blocks = parseBlocks('# Titre\n\nUn paragraphe\nsur deux lignes.\n\n- un\n  - un bis\n- deux\n\n1. premier\n2. second');
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'list', 'list']);
    expect(blocks[1]).toEqual({ kind: 'paragraph', text: 'Un paragraphe sur deux lignes.' });
    expect(blocks[2]).toMatchObject({ ordered: false, items: [{ text: 'un', children: ['un bis'] }, { text: 'deux', children: [] }] });
    expect(blocks[3]).toMatchObject({ ordered: true, items: [{ text: 'premier' }, { text: 'second' }] });
  });

  it('renders bold and open fields as elements, and text as text', () => {
    const html = renderToString(<Markdown source={'**Éditeur** : [À COMPLÉTER : nom] <script>alert(1)</script>'} />);
    expect(html).toContain('<strong>Éditeur</strong>');
    expect(html).toContain('<mark class="todo">[À COMPLÉTER : nom]</mark>');
    expect(html).not.toContain('<script>');
  });
});
