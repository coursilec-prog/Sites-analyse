/**
 * `verify` (before any campaign): checks with Bouncer the address an email would go to, one per
 * company, generic first. An invalid address is kept as « invalid » so that it is neither used nor
 * paid for again; a catch-all address is used only if the configuration allows it.
 */
import { RefusalError, need } from '../context';
import { CONTACT_ORDER, sendableVerifications } from '../enrich/contacts';
import { isSuppressed } from '../guards/suppression';
import { AdapterNotConnectedError } from '../web/http';
import { limitOf } from './options';
import type { JobDefinition } from './types';

interface Row {
  id: number;
  email: string;
}

export const verifyJob: JobDefinition = {
  name: 'verify',
  summary: 'Vérifie (Bouncer) l’adresse retenue pour chaque entreprise avant toute campagne ; une adresse invalide n’est jamais utilisée.',
  adapters: ['bouncer'],
  secrets: ['E3D_BOUNCER_KEY'],
  readsUntrustedWeb: false,
  async run(ctx) {
    const bouncer = need(ctx, 'bouncer');
    const usable = sendableVerifications(ctx.config.agents.sending.allowCatchAll);
    const unitCost = ctx.config.agents.unitCostsUsd.bouncer;
    const limit = limitOf(ctx, 100);
    let checked = 0;
    while (checked < limit) {
      // The next address to check: companies that have no usable address yet, best candidate first.
      const row = ctx.db.get<Row>(
        `SELECT ct.id, ct.email FROM contacts ct JOIN companies c ON c.id = ct.company_id
         WHERE ct.verification = 'unverified' AND ct.opted_out = 0 AND c.status IN ('sourced', 'approved')
           AND NOT EXISTS (SELECT 1 FROM contacts u WHERE u.company_id = ct.company_id AND u.opted_out = 0
                           AND u.verification IN (${usable.map(() => '?').join(', ')}))
         ORDER BY c.id, ${CONTACT_ORDER} LIMIT 1`,
        usable,
      );
      if (!row) break;
      if (isSuppressed(ctx.db, { email: row.email })) {
        ctx.db.run('UPDATE contacts SET opted_out = 1 WHERE id = ?', [row.id]);
        ctx.journal.count('suppressed');
        continue;
      }
      ctx.budget.reserve(unitCost, 'vérification Bouncer');
      let result;
      try {
        result = await bouncer.verify(row.email);
      } catch (error) {
        if (error instanceof AdapterNotConnectedError) throw new RefusalError(error.message);
        throw error;
      }
      ctx.budget.charge(unitCost);
      checked += 1;
      ctx.db.run('UPDATE contacts SET verification = ?, verified_at = ? WHERE id = ?', [result.verification, ctx.clock.now().toISOString(), row.id]);
      ctx.journal.count(`verification_${result.verification.replace('-', '_')}`);
    }
    return { status: 'ok', summary: `${checked} adresse(s) vérifiée(s).` };
  },
};
