import { describe, expect, it } from 'vitest';
import { NBSP, TemplateVariableError, clientTemplateVariables, openFields, renderTemplateSource, templateVariables } from '../src/index';
import { makeClient } from './fixtures';

const source = `Client${NBSP}: {{clientLegalName}} ({{ clientSiret }}). Éditeur${NBSP}: [À COMPLÉTER${NBSP}: nom de l'éditeur]. {{clientLegalName}}`;

describe('renderTemplateSource', () => {
  it('lists the variables and the open fields of a template', () => {
    expect(templateVariables(source)).toEqual(['clientLegalName', 'clientSiret']);
    expect(openFields(source)).toEqual([`[À COMPLÉTER${NBSP}: nom de l'éditeur]`]);
  });

  it('replaces the variables and leaves the open fields visible', () => {
    const output = renderTemplateSource(source, { clientLegalName: 'Atelier Test SARL', clientSiret: 'SIRET-DE-TEST', unused: 'x' });
    expect(output).toBe(
      `Client${NBSP}: Atelier Test SARL (SIRET-DE-TEST). Éditeur${NBSP}: [À COMPLÉTER${NBSP}: nom de l'éditeur]. Atelier Test SARL`,
    );
  });

  it('fails cleanly, naming every missing or blank variable', () => {
    expect(() => renderTemplateSource(source, {})).toThrow(TemplateVariableError);
    try {
      renderTemplateSource(source, { clientLegalName: '  ' }, 'cgv');
      expect.unreachable();
    } catch (error) {
      expect((error as TemplateVariableError).missing).toEqual(['clientLegalName', 'clientSiret']);
      expect((error as TemplateVariableError).message).toContain('"cgv"');
    }
  });

  it('does not expand a value a second time', () => {
    expect(renderTemplateSource('{{a}}', { a: '{{b}}', b: 'x' })).toBe('{{b}}');
  });
});

describe('clientTemplateVariables', () => {
  it('reads the client configuration and never guesses what is missing', () => {
    const variables = clientTemplateVariables(makeClient());
    expect(variables).toMatchObject({
      clientName: 'Atelier Test',
      clientLegalName: 'Atelier Test SARL',
      estimatorUrl: 'https://estimation.exemple.test',
      retentionMonths: '12',
      emailProvider: 'Brevo',
      clientRge: 'Sans objet',
    });
    expect(variables.clientAddress).toBe(`[À COMPLÉTER${NBSP}: adresse du siège de l'entreprise]`);
    expect(openFields(Object.values(variables).join(' '))).toHaveLength(3);
    const full = clientTemplateVariables(
      makeClient({
        contact: { address: 'ADRESSE-DE-TEST', phone: 'TELEPHONE-DE-TEST' },
        legal: { insurance: { insurer: 'Assureur Test', policy: 'P-1' }, rge: { domains: ['Pompes à chaleur'], validUntil: '2027-06-30' } },
      }),
    );
    expect(full.clientInsurance).toBe('Assureur Test, contrat n° P-1');
    expect(full.clientRge).toBe("Pompes à chaleur (valable jusqu'au 30/06/2027)");
    expect(openFields(Object.values(full).join(' '))).toEqual([]);
  });
});
