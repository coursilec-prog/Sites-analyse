/**
 * Default adapters by mode. Simulation: fixtures only, no network. Live: free public reads only;
 * paid and sending services stay « non branché » until a key, an account and an approval exist.
 */
import type { AdapterFactory } from './adapters';
import type { Clock } from './clock';
import type { LoadedConfig } from './config';
import type { RunMode } from './paths';

export function defaultAdapters(_mode: RunMode, _config: LoadedConfig, _clock: Clock): AdapterFactory {
  return {};
}
