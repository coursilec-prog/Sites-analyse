/**
 * `pnpm dashboard` (simulation by default, `-- --live` for the real data): serves the dashboard on
 * 127.0.0.1, port 5356 plus E3D_PORT_OFFSET. Stop it with Ctrl+C.
 */
import { loadConfig } from '../src/config';
import { DASHBOARD_PORT, startDashboard } from '../src/dashboard/server';
import { DataStore, resolveLocations } from '../src/paths';

const mode = process.argv.includes('--live') ? 'live' : 'simulation';
const offset = Number(process.env.E3D_PORT_OFFSET ?? '0');
if (!Number.isInteger(offset) || offset < 0 || offset > 10_000) throw new Error('E3D_PORT_OFFSET invalide.');
const locations = resolveLocations(mode, process.env);
const store = new DataStore(locations.root);
const config = loadConfig(locations.configDir, mode);
const dashboard = await startDashboard({ port: DASHBOARD_PORT + offset, mode, store, config });
console.log(`Tableau de bord (${mode}) : ${dashboard.url}`);
const stop = (): void => {
  void dashboard.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
