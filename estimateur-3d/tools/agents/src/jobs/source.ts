/**
 * `source` (weekly, no LLM): companies of one trade in one department, from the ADEME RGE list
 * (energy trades) and the API Recherche d'entreprises (NAF filter). Closed companies, directories
 * given as websites and suppressed companies are dropped before anything is stored.
 */
import { parisDay } from '../clock';
import { need } from '../context';
import { isSuppressed } from '../guards/suppression';
import { normalizeDomain } from '../guards/normalize';
import { TARGETING, matchesTrade, nafQueryCodes } from '../sources/naf';
import { addDatasetContact, mergeCompanies, upsertCompany } from '../sources/store';
import type { SourcedCompany } from '../sources/types';
import { normalizeWebsite } from '../sources/types';
import { AdapterNotConnectedError } from '../web/http';
import { limitOf, requireDepartment, requireTrade } from './options';
import type { JobDefinition } from './types';

export const sourceJob: JobDefinition = {
  name: 'source',
  summary: 'Source un métier dans un département (liste RGE de l’ADEME, API Recherche d’entreprises), dédoublonné contre la liste de suppression.',
  adapters: ['ademe', 'rechercheEntreprises', 'places'],
  secrets: ['E3D_GOOGLE_PLACES_KEY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    const trade = requireTrade(ctx);
    const department = requireDepartment(ctx);
    const limit = limitOf(ctx, 200);
    const targeting = TARGETING[trade];
    const now = ctx.clock.now();
    const day = parisDay(now);
    const bySiren = new Map<string, SourcedCompany>();
    const keep = (company: SourcedCompany): void => {
      const known = bySiren.get(company.siren);
      bySiren.set(company.siren, known ? mergeCompanies(known, company) : company);
    };

    if (targeting.rgeDomains.length > 0) {
      const ademe = await need(ctx, 'ademe').fetch({ domains: targeting.rgeDomains, department, today: day, maxPages: Math.ceil(limit / 200) + 1 });
      ctx.journal.count('ademe_lines', ademe.lines);
      ctx.journal.count('ademe_expired', ademe.skipped.expired);
      ctx.journal.count('ademe_not_for_individuals', ademe.skipped.notForIndividuals);
      if (ademe.companies.length > 0) ctx.store.appendJsonl(`raw/ademe-rge/${day}.jsonl`, ademe.companies);
      ademe.companies.forEach(keep);
    }

    const naf = nafQueryCodes(trade, ctx.config.agents.naf.nomenclature);
    const registry = await need(ctx, 'rechercheEntreprises').fetch({
      naf,
      department,
      keyword: targeting.keyword,
      maxPages: Math.ceil(limit / 25),
    });
    ctx.journal.count('registry_results', registry.results);
    if (registry.companies.length > 0) ctx.store.appendJsonl(`raw/recherche-entreprises/${day}.jsonl`, registry.companies);
    for (const company of registry.companies) {
      if (!matchesTrade(trade, company.naf)) {
        ctx.journal.count('other_activity');
        continue;
      }
      keep(company);
    }

    const places = need(ctx, 'places');
    let placesConnected = true;
    let stored = 0;
    for (const company of [...bySiren.values()].slice(0, limit)) {
      if (!company.active) {
        ctx.journal.count('closed');
        continue;
      }
      const domain = company.website ? normalizeDomain(company.website) : null;
      if (isSuppressed(ctx.db, { siren: company.siren, domain, email: company.datasetEmail })) {
        ctx.journal.count('suppressed');
        continue;
      }
      let placeId: string | null = null;
      if (company.website === null && placesConnected) {
        try {
          ctx.budget.reserve(ctx.config.agents.unitCostsUsd.places, 'Google Places');
          const found = await places.findWebsite({ name: company.name, postcode: company.postcode, city: company.city });
          ctx.budget.charge(ctx.config.agents.unitCostsUsd.places);
          ctx.journal.count('places_lookups');
          placeId = found?.placeId ?? null;
          const site = normalizeWebsite(found?.websiteUri);
          if (site.website) {
            company.website = site.website;
            company.websiteSource = 'google-places';
            if (isSuppressed(ctx.db, { domain: site.domain })) {
              ctx.journal.count('suppressed');
              continue;
            }
          }
        } catch (error) {
          if (!(error instanceof AdapterNotConnectedError)) throw error;
          placesConnected = false;
          ctx.journal.count('places_not_connected');
        }
      }
      if (company.website === null) ctx.journal.count('without_website');
      const { id, created } = upsertCompany(ctx.db, company, trade, now.toISOString());
      ctx.journal.count(created ? 'new' : 'updated');
      // Only the place id is kept durably; the website it gave is dated, for the 30-day cache rule.
      if (placeId) ctx.db.run('UPDATE companies SET place_id = ?, place_fetched_at = ? WHERE id = ?', [placeId, now.toISOString(), id]);
      if (company.datasetEmail) {
        const result = addDatasetContact(ctx.db, id, company.datasetEmail, now.toISOString());
        ctx.journal.count(`dataset_email_${result}`);
      }
      stored += 1;
    }
    return { status: 'ok', summary: `${stored} entreprise(s) enregistrée(s) pour ${trade} dans le ${department}.` };
  },
};
