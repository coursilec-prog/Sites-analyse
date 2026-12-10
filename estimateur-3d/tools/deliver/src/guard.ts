/**
 * The delivery folder of a client holds business data (recipients, webhook, Sheet, prices). It must
 * never end up in a commit: inside a git working tree, every file the tool writes must be ignored by
 * git, otherwise the tool writes nothing.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DeliverError } from './context';
import type { Context } from './context';
import { clientPaths, CLIENT_ID } from './paths';
import type { ClientPaths } from './paths';

/** Representative files of a client folder, from its root to its deliverable. */
const PROBES = ['questionnaire.json', 'journal.jsonl', 'livraison.json', 'configs/clients/{id}/config.json', 'rapports/config.md', 'remise/fiche-de-remise.md', 'livrable/dist/index.html'];

const checked = new Set<string>();

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

/** Throws when `root` is inside a git working tree and one of its files would not be ignored. */
export function assertIgnoredByGit(root: string, clientId: string): void {
  if (checked.has(root)) return;
  let existing = root;
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) break;
    existing = parent;
  }
  let top: string;
  try {
    top = git(['rev-parse', '--show-toplevel'], existing);
  } catch {
    checked.add(root);
    return; // not in a git working tree
  }
  const exposed = PROBES.map((probe) => join(root, probe.replace('{id}', clientId))).filter((path) => {
    try {
      execFileSync('git', ['check-ignore', '-q', path], { cwd: top, stdio: 'ignore' });
      return false;
    } catch {
      return true;
    }
  });
  if (exposed.length > 0) {
    throw new DeliverError(
      `Dossier client refusé : ${root} est dans le dépôt git ${top} sans y être ignoré. Les destinataires, le webhook, la feuille et les prix du client finiraient dans un commit. Rien n'est écrit. Utilisez le dossier par défaut (data/clients/, ignoré) ou un E3D_DELIVER_DIR hors du dépôt, ou ignorez ce dossier dans .gitignore.`,
      2,
      exposed.slice(0, 3).map((path) => `non ignoré : ${path}`),
    );
  }
  checked.add(root);
}

/** Paths of a client, after checking its identifier and that git ignores its folder. */
export function clientFolder(ctx: Context, clientId: string): ClientPaths {
  if (!CLIENT_ID.test(clientId)) throw new DeliverError(`Identifiant de client invalide : « ${clientId} » (minuscules, chiffres et tirets).`);
  const paths = clientPaths(ctx.clientsDir, clientId);
  assertIgnoredByGit(paths.root, clientId);
  return paths;
}
