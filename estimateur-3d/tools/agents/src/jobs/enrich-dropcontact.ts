/**
 * `enrich-dropcontact` (fallback, off by default): asks Dropcontact for a nominative professional
 * address when a company publishes none. Refused for sole traders and companies under 10 employees
 * or of unknown size; the address must be on the company's own domain. Kept apart from `enrich`
 * so that the job reading web pages holds no key.
 */
import { RefusalError, need } from '../context';
import { addProviderContact } from '../enrich/contacts';
import type { CompanyForContact } from '../enrich/contacts';
import { dropcontactAllowed } from '../guards/provenance';
import { isSuppressed } from '../guards/suppression';
import { AdapterNotConnectedError } from '../web/http';
import { departmentFilter, limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

interface Row {
  id: number;
  siren: string | null;
  name: string;
  website: string | null;
  domain: string | null;
  sole_trader: number | null;
  headcount_band: string | null;
}

export const enrichDropcontactJob: JobDefinition = {
  name: 'enrich-dropcontact',
  summary: 'Repli Dropcontact (désactivé par défaut) pour les sociétés d’au moins 10 salariés dont le site ne publie aucune adresse.',
  adapters: ['dropcontact'],
  secrets: ['E3D_DROPCONTACT_KEY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    if (!ctx.config.agents.enrichment.dropcontactEnabled) {
      throw new RefusalError('Dropcontact est désactivé dans la configuration (enrichment.dropcontactEnabled) : usage à faire valider.');
    }
    const dropcontact = need(ctx, 'dropcontact');
    const unitCost = ctx.config.agents.unitCostsUsd.dropcontact;
    const rows = ctx.db.all<Row>(
      `SELECT c.id, c.siren, c.name, c.website, c.domain, c.sole_trader, c.headcount_band FROM companies c
       WHERE c.status = 'sourced' AND c.enriched_at IS NOT NULL AND c.siren IS NOT NULL AND c.domain IS NOT NULL
         AND (:refresh = 1 OR c.provider_checked_at IS NULL)
         AND (:trade IS NULL OR c.trade = :trade) AND (:department IS NULL OR c.department = :department)
         AND NOT EXISTS (SELECT 1 FROM contacts ct WHERE ct.company_id = c.id AND ct.opted_out = 0 AND ct.verification <> 'invalid')
       ORDER BY c.id LIMIT :limit`,
      { trade: tradeFilter(ctx), department: departmentFilter(ctx), refresh: ctx.options.refresh === true, limit: limitOf(ctx, 20) },
    );
    let added = 0;
    for (const row of rows) {
      const company: CompanyForContact = {
        id: row.id,
        domain: row.domain,
        soleTrader: row.sole_trader === null ? null : row.sole_trader === 1,
        headcountBand: row.headcount_band,
      };
      const gate = dropcontactAllowed(company);
      if (!gate.allowed) {
        ctx.journal.count('not_eligible');
        continue;
      }
      if (isSuppressed(ctx.db, { siren: row.siren, domain: row.domain })) {
        ctx.journal.count('suppressed');
        continue;
      }
      ctx.budget.reserve(unitCost, 'Dropcontact');
      let found;
      try {
        found = await dropcontact.findNominative({ siren: row.siren as string, company: row.name, website: row.website });
      } catch (error) {
        if (error instanceof AdapterNotConnectedError) throw new RefusalError(error.message);
        throw error;
      }
      const now = ctx.clock.now().toISOString();
      ctx.db.run('UPDATE companies SET provider_checked_at = ? WHERE id = ?', [now, row.id]);
      ctx.journal.count('queries');
      if (!found) {
        ctx.journal.count('nothing_found');
        continue;
      }
      // Billed per address found (estimate, to be checked against the invoices).
      ctx.budget.charge(unitCost);
      if (isSuppressed(ctx.db, { email: found.email })) {
        ctx.journal.count('address_suppressed');
        continue;
      }
      const result = addProviderContact(ctx.db, company, found.email, now);
      ctx.journal.count(`address_${result}`);
      if (result === 'added') added += 1;
    }
    return { status: 'ok', summary: `${rows.length} société(s) examinée(s), ${added} adresse(s) nominative(s) ajoutée(s).` };
  },
};
