import { describe, expect, it } from 'vitest';
import { NBSP, TemplateVariableError, findForbiddenWording, openFields, templateVariables, typographyIssues } from '../src/index';
import { TEMPLATE_NAMES, listTemplateFiles, readTemplate, renderTemplate, type TemplateName } from '../src/templates';

const BOX = `> **BROUILLON${NBSP}: à faire relire par un juriste avant tout usage. Ne constitue pas un avis juridique.**`;
const files = listTemplateFiles() as TemplateName[];

function parts(name: TemplateName) {
  const source = readTemplate(name);
  const cut = source.indexOf('\n---\n');
  return { source, header: source.slice(0, cut), body: source.slice(cut + 5) };
}

/** Names quoted in backticks on the "Variables injectées" line of the header. */
function declaredVariables(header: string): string[] {
  const line = header.split('\n').find((candidate) => candidate.startsWith('**Variables injectées**')) ?? '';
  return [...line.matchAll(/`([A-Za-z0-9]+)`/g)].map((match) => match[1] as string);
}

const sampleVariables = (names: string[]) => Object.fromEntries(names.map((name) => [name, `valeur-${name}`]));

describe('legal templates', () => {
  it('ships exactly the templates announced by the package', () => {
    expect(files).toEqual([...TEMPLATE_NAMES].sort());
  });

  describe.each(files)('%s', (name) => {
    const { source, header, body } = parts(name);

    it('starts with the draft box and lists its open points', () => {
      expect(source.split('\n')[0]).toBe(BOX);
      expect(header).toContain('**Champs à compléter**');
      expect(header).toContain('**Points ouverts**');
      expect(body.trimStart().startsWith('# ')).toBe(true);
    });

    it('lists in its header exactly the fields and variables used in its body', () => {
      expect(openFields(body).length).toBeGreaterThan(0);
      expect(openFields(header).sort()).toEqual(openFields(body).sort());
      expect(templateVariables(header)).toEqual([]);
      expect(declaredVariables(header).sort()).toEqual(templateVariables(body).sort());
    });

    it('contains no forbidden wording and respects the typography', () => {
      expect(findForbiddenWording(source).map((match) => `${match.id}: ${match.excerpt}`)).toEqual([]);
      expect(typographyIssues(source)).toEqual([]);
    });

    it('contains no invented name, identification number, address, phone or email', () => {
      const prose = source.replace(/\bhttps?:\/\/\S+/g, '');
      expect(prose).not.toMatch(/\b\d{3}[  ]?\d{3}[  ]?\d{3}\b/); // SIREN, SIRET
      expect(prose).not.toMatch(/\b\d{9,}\b/);
      expect(prose).not.toMatch(/\b\d{5}\s+\p{Lu}/u); // postcode and town
      expect(prose).not.toMatch(/\b\d+,? (?:bis |ter )?(?:rue|avenue|boulevard|chemin|impasse|allée|place|route|quai)\b/i);
      expect(prose).not.toMatch(/(?:\+\d{2,3}|\b0\d)(?:[ . ]?\d{2}){4}/); // phone
      expect(prose).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // email
      expect(prose.toLowerCase()).not.toMatch(/digiflowx|estimpro|digi talk/);
    });

    it('fails cleanly on a missing variable, and keeps the box and the open fields once rendered', () => {
      const variables = templateVariables(body);
      if (variables.length > 0) {
        expect(() => renderTemplate(name, {})).toThrow(TemplateVariableError);
        expect(() => renderTemplate(name, sampleVariables(variables.slice(1)))).toThrow(variables[0]);
      }
      const rendered = renderTemplate(name, sampleVariables(variables));
      expect(rendered).not.toMatch(/\{\{/);
      expect(rendered.split('\n')[0]).toBe(BOX);
      expect(openFields(rendered).sort()).toEqual(openFields(source).sort());
      for (const variable of variables) expect(rendered).toContain(`valeur-${variable}`);
    });
  });

  it('never gives a French identification number or origin claim to the editor', () => {
    for (const name of files.filter((file) => file.endsWith('-editeur') || file === 'registre-interet-legitime')) {
      expect(readTemplate(name)).not.toMatch(/SIRET|SIREN|Fabriqué en France/i);
    }
  });
});
