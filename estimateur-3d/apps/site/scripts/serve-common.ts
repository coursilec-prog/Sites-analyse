import config from '../site.config';
import { buildDemos } from '../tools/demos';
import { localParentOrigins } from '../tools/ports';

/** Builds (or reuses) every demonstration of the configuration that exists in `configs/clients`. */
export async function localDemos(): Promise<Map<string, string>> {
  const ids = config.trades.flatMap((trade) => (trade.demo ? [trade.demo] : []));
  return buildDemos({ clientIds: ids, parentOrigins: localParentOrigins() });
}
