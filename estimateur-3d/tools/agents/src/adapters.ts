/**
 * External services, behind adapters. In simulation every adapter answers from versioned fixtures
 * (fictitious data). In live mode, only free public reads are wired (ADEME, Recherche d'entreprises,
 * the prospect's own website); every paid or sending service answers « non branché ».
 */
import type { PageSpeedClient } from './audit/pagespeed';
import type { BouncerClient } from './enrich/bouncer';
import type { DropcontactClient } from './enrich/dropcontact';
import type { LlmClient } from './llm/types';
import type { SmartleadClient } from './push/smartlead';
import type { ReplyFeed } from './replies/feed';
import type { AdemeClient } from './sources/ademe-rge';
import type { PlacesSource } from './sources/google-places';
import type { RechercheEntreprisesClient } from './sources/recherche-entreprises';
import type { SiteFetcher } from './web/fetcher';

export interface Adapters {
  ademe: AdemeClient;
  rechercheEntreprises: RechercheEntreprisesClient;
  places: PlacesSource;
  /** Reads a prospect's own website (robots.txt, polite rate, same site only). */
  web: SiteFetcher;
  dropcontact: DropcontactClient;
  bouncer: BouncerClient;
  pagespeed: PageSpeedClient;
  /** Language model: copy and replies only, never a job that reads web pages. */
  llm: LlmClient;
  /** Sending platform: only `push`, simulated in this version. */
  smartlead: SmartleadClient;
  /** Events of the sending platform (read only). */
  replyFeed: ReplyFeed;
}

export type AdapterFactory = { [K in keyof Adapters]: () => Adapters[K] };
