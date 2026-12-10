/**
 * External services, behind adapters. In simulation every adapter answers from versioned fixtures
 * (fictitious data). In live mode, only free public reads are wired (ADEME, Recherche d'entreprises,
 * the prospect's own website); every paid or sending service answers « non branché ».
 */
export interface Adapters {}

export type AdapterFactory = { [K in keyof Adapters]: () => Adapters[K] };
