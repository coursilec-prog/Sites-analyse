/**
 * Builds the four demonstrations once before the end-to-end tests: they run against the real
 * build output, never against the dev server. Variants of the pergola demonstration are built
 * as well, from a temporary copy of its configuration and template, for the settings and the
 * field types that no demonstration uses. `E3D_E2E_SKIP_BUILD=1` reuses the last builds.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { appRoot, DEMOS, distOf, VARIANT_BOOKING, VARIANT_PHONE, VARIANTS } from './helpers';

const repoRoot = join(appRoot, '../..');

const CHANGES: Record<string, (config: Record<string, any>) => void> = {
  'demo-sans-prix': (config) => {
    config.flags.hidePrice = true;
  },
  'demo-prix-apres-contact': (config) => {
    config.flags.showPriceBeforeContact = false;
    config.contact.phone = VARIANT_PHONE;
    config.booking = { url: VARIANT_BOOKING, provider: 'autre' };
    config.brand.logo = { src: '/logo.svg', alt: 'Entreprise Démo' };
  },
};

/** Files of the `public/` folder of a variant. */
const PUBLIC_FILES: Record<string, Record<string, string>> = {
  'demo-prix-apres-contact': {
    'logo.svg':
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40"><rect width="96" height="40" rx="8" fill="#1f3a5f"/><path d="M14 28 28 12l14 16M54 28V12h10a6 6 0 0 1 0 12H54m24 4V12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  },
};

/** Field types that no template of the repository uses yet, added to the "projet" step of the pergola. */
const EXTRA_FIELDS: Record<string, Record<string, unknown>> = {
  acces: {
    id: 'acces',
    type: 'select',
    label: 'Accès au chantier',
    required: true,
    options: [
      { id: 'facile', label: 'Accès facile' },
      { id: 'etroit', label: 'Passage étroit' },
      { id: 'etage', label: 'En étage' },
    ],
    affects: [],
  },
  adresse: { id: 'adresse', type: 'address', label: 'Adresse du chantier', required: false, affects: [] },
  pieces: { id: 'pieces', type: 'rooms', label: 'Pièces concernées', required: false, affects: [] },
  prestations: { id: 'prestations', type: 'lines', label: 'Prestations complémentaires', required: false, affects: [] },
};

const TEMPLATE_CHANGES: Record<string, (template: Record<string, any>) => void> = {
  'demo-tous-champs': (template) => {
    Object.assign(template.fields, EXTRA_FIELDS);
    const step = (template.steps as { id: string; fields: string[] }[]).find((candidate) => candidate.id === 'projet');
    if (!step) throw new Error('step "projet" not found in the pergola template');
    step.fields.push(...Object.keys(EXTRA_FIELDS));
  },
};

/** Each variant gets its own configuration root, so that one can also alter its template. */
function makeVariant(id: string): string {
  const root = mkdtempSync(join(tmpdir(), 'e3d-e2e-configs-'));
  cpSync(join(repoRoot, 'configs/templates'), join(root, 'configs/templates'), { recursive: true });
  const templatePath = join(root, 'configs/templates/pergola.json');
  const template = JSON.parse(readFileSync(templatePath, 'utf8')) as Record<string, any>;
  TEMPLATE_CHANGES[id]?.(template);
  writeFileSync(templatePath, JSON.stringify(template, null, 2));
  const config = JSON.parse(readFileSync(join(repoRoot, 'configs/clients/demo-pergola/config.json'), 'utf8')) as Record<string, any>;
  config.clientId = id;
  CHANGES[id]?.(config);
  mkdirSync(join(root, 'configs/clients', id), { recursive: true });
  writeFileSync(join(root, 'configs/clients', id, 'config.json'), JSON.stringify(config, null, 2));
  for (const [name, content] of Object.entries(PUBLIC_FILES[id] ?? {})) {
    mkdirSync(join(root, 'configs/clients', id, 'public'), { recursive: true });
    writeFileSync(join(root, 'configs/clients', id, 'public', name), content);
  }
  return root;
}

async function buildClient(id: string, outDir: string): Promise<void> {
  process.env.E3D_CLIENT = id;
  await build({ root: appRoot, configFile: join(appRoot, 'vite.config.ts'), logLevel: 'error', build: { outDir, emptyOutDir: true } });
}

export default async function setup(): Promise<void> {
  const all = [...DEMOS, ...VARIANTS];
  if (process.env.E3D_E2E_SKIP_BUILD === '1' && all.every((demo) => existsSync(join(distOf(demo), 'index.html')))) return;
  const previous = { client: process.env.E3D_CLIENT, root: process.env.E3D_CONFIG_ROOT, nodeEnv: process.env.NODE_ENV };
  const roots: string[] = [];
  try {
    delete process.env.E3D_CONFIG_ROOT;
    // Vitest sets NODE_ENV to "test", with which Vite emits development JSX (source paths and lines of
    // every element): the pages under test, and their measured weight, must be the ones that ship.
    process.env.NODE_ENV = 'production';
    for (const demo of DEMOS) await buildClient(demo.id, distOf(demo));
    for (const variant of VARIANTS) {
      const root = makeVariant(variant.id);
      roots.push(root);
      process.env.E3D_CONFIG_ROOT = root;
      await buildClient(variant.id, distOf(variant));
    }
  } finally {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    if (previous.client === undefined) delete process.env.E3D_CLIENT;
    else process.env.E3D_CLIENT = previous.client;
    if (previous.root === undefined) delete process.env.E3D_CONFIG_ROOT;
    else process.env.E3D_CONFIG_ROOT = previous.root;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
  }
}
