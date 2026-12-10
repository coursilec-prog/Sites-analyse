/**
 * Command line of the delivery chain: `pnpm deliver <commande> --client <id> [options]`.
 * Every command stops with a clear message and a non-zero code when an input is missing (2) or a
 * criterion is not met (1). Secrets are never read from the arguments.
 */
import { parseArgs } from 'node:util';
import { COMMANDS } from './commands';
import { DeliverError, EXIT, processContext } from './context';
import type { Context } from './context';
import { assertNoSecretInArguments } from './journal';
import { OPTIONS } from './options';
import type { CliValues } from './options';

export const USAGE = `Livraison d'un estimateur : pnpm deliver <commande> --client <id> [options]

  questionnaire  --client <id> --metier <métier>     écrit un questionnaire vierge à remplir
  config         --client <id> [--questionnaire <f>]  questionnaire -> configs/clients/<id>/config.json
  acceptation    --client <id> [--derogation <motif> --par <nom>]
                                                       banc à ±15 % sur au moins 3 devis réels
  build          --client <id>                         build du client et Function -> livrable/
  controle       --client <id>                         contrôle du livrable avant envoi
  deploiement    --client <id> [--projet <nom>] [--reel]
                                                       à blanc par défaut ; --reel exige une confirmation tapée
  recette        --client <id> --local | --url <url> [--envoi-test]
                                                       recette locale (wrangler pages dev) ou en ligne
  remise         --client <id> [--date <AAAA-MM-JJ>] [--retrait-acces <AAAA-MM-JJ>] [--contact-editeur <email>]
                                                       fiche de remise, pages légales, intégration, révocations
  bilan          --client <id> [--statistiques <f>] [--demandes <n>] [--performance <f>] [--date <AAAA-MM-JJ>]
                                                       compte rendu à sept jours, sans appel à un service
  journal        --client <id>                         journal de livraison
  etat           --client <id>                         étapes faites et prochaine commande
  tableau                                              livraisons en cours et indicateurs

Dossier des clients : data/clients/ (ignoré par git), ou E3D_DELIVER_DIR.
Détails : tools/deliver/README.md`;

/** Runs one command line. Returns the exit code; never exits the process itself. */
export async function main(argv: readonly string[], ctx: Context): Promise<number> {
  try {
    assertNoSecretInArguments(argv);
    const [name, ...rest] = argv;
    if (!name || name === 'aide' || name === '--help' || name === '-h') {
      ctx.io.raw(USAGE);
      return name ? EXIT.ok : EXIT.input;
    }
    const command = COMMANDS[name];
    if (!command) {
      ctx.io.warn(`Commande inconnue : « ${name} ».`);
      ctx.io.raw(USAGE);
      return EXIT.input;
    }
    let values: CliValues;
    try {
      ({ values } = parseArgs({ args: [...rest], options: OPTIONS, strict: true, allowPositionals: false }) as { values: CliValues });
    } catch (error) {
      throw new DeliverError(`Option invalide : ${error instanceof Error ? error.message : String(error)}`);
    }
    if (values.help) {
      ctx.io.raw(USAGE);
      return EXIT.ok;
    }
    return await command(ctx, values);
  } catch (error) {
    if (error instanceof DeliverError) {
      ctx.io.warn(error.message);
      for (const detail of error.details) ctx.io.warn(`  - ${detail}`);
      return error.exitCode;
    }
    throw error;
  }
}

const invokedDirectly = process.argv[1] !== undefined && /[\\/]cli\.(?:ts|js|mjs)$/.test(process.argv[1]);
if (invokedDirectly) {
  // Output piped into `head` or a pager that quits early: stop quietly.
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(process.exitCode ?? 0);
    throw error;
  });
  main(process.argv.slice(2), processContext()).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`Erreur inattendue : ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
      process.exitCode = EXIT.refused;
    },
  );
}
