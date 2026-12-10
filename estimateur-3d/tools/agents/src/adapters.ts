/**
 * External services, behind adapters. In simulation every adapter answers from versioned fixtures
 * (fictitious data). In live mode, only free public reads are wired (ADEME, Recherche d'entreprises,
 * the prospect's own website); every paid or sending service answers « non branché ».
 */
import type { AdemeClient } from './sources/ademe-rge';
import type { PlacesSource } from './sources/google-places';
import type { RechercheEntreprisesClient } from './sources/recherche-entreprises';

export interface Adapters {
  ademe: AdemeClient;
  rechercheEntreprises: RechercheEntreprisesClient;
  places: PlacesSource;
}

export type AdapterFactory = { [K in keyof Adapters]: () => Adapters[K] };
