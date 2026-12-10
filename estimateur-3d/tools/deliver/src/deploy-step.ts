/**
 * Step 4: going live on the Cloudflare Pages account of the client, by direct upload.
 *
 * By default nothing is executed: the command prints the exact sequence (prerequisites, wrangler
 * commands, API requests, actions of the client) and writes it in the report. The real mode needs
 * `--reel`, a deliverable checked and covered by the bench, a real client, the token in the
 * environment, a terminal, and a typed confirmation. Only then is anything sent to Cloudflare.
 * Secrets are never arguments: the client types them at the prompt of wrangler, or they are piped
 * on its standard input (generated salt, Sheet address).
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { buildPagesVariables } from '@e3d/lead';
import { currentAcceptance } from './acceptance-step';
import { livrableDigest, readManifest } from './build-step';
import { loadClient, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { writeText } from './files';
import { lastEntry } from './journal';
import { COMPATIBILITY_DATE } from './local';
import { typographyMarkdown } from './text';

export const CLOUDFLARE_API = 'https://api.cloudflare.com/client/v4';
const PROJECT_NAME = /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/;
const PRODUCTION_BRANCH = 'main';

export type SecretSource = 'saisi par le client' | 'généré, envoyé sur l’entrée standard' | 'lu dans la config, envoyé sur l’entrée standard';

export interface PlanStep {
  id: string;
  title: string;
  /** `wrangler`: run here; `api`: request to the Cloudflare API; `client`: done by the client; `controle`: verification. */
  kind: 'wrangler' | 'api' | 'client' | 'controle';
  /** The exact command or request, with secrets named and never valued. */
  display: string;
  note?: string;
}

export interface DeployPlan {
  project: string;
  host: string;
  vars: Record<string, string>;
  secrets: { name: string; source: SecretSource }[];
  prerequisites: string[];
  steps: PlanStep[];
  rateLimiting: string[];
  warnings: string[];
}

export function defaultProjectName(clientId: string): string {
  return `estimateur-${clientId}`.slice(0, 58).replace(/-+$/, '');
}

function shellQuote(value: string): string {
  return /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildPlan(client: LoadedClient, project: string): DeployPlan {
  const { config, settings } = client;
  const host = config.domain.host;
  const { vars, secrets } = buildPagesVariables(config, { leadFrom: settings.leadFrom });
  const plain: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) if (value !== undefined) plain[key] = value;
  const sources: DeployPlan['secrets'] = secrets.map((name) => ({
    name,
    source: name === 'IP_SALT' ? 'généré, envoyé sur l’entrée standard' : name === 'SHEET_URL' ? 'lu dans la config, envoyé sur l’entrée standard' : 'saisi par le client',
  }));
  const channel = config.leads.channel;
  const dns = settings.dnsProvider ?? 'hébergeur DNS du client';
  const onCloudflareDns = (settings.dnsProvider ?? '').toLowerCase() === 'cloudflare';
  const envVars = Object.fromEntries(Object.entries(plain).map(([key, value]) => [key, { type: 'plain_text', value }]));

  const prerequisites = [
    'Compte Cloudflare au nom du client, double authentification activée. Le projet est créé dans ce compte, jamais dans celui du prestataire.',
    "Jeton d'API créé par le client (Mon profil > Jetons d'API > Créer un jeton personnalisé) : permission « Compte > Cloudflare Pages > Modifier », limité à son compte, avec une date d'expiration courte. Il n'existe pas de rôle limité à un seul projet : ce jeton donne accès à tous les projets Pages du compte. Transmis par un canal sûr, lu ici dans CLOUDFLARE_API_TOKEN, jamais en argument.",
    'Identifiant du compte (barre latérale du tableau de bord) dans CLOUDFLARE_ACCOUNT_ID.',
    `Widget Turnstile créé par le client avec le nom d'hôte ${host} ; sa clé de site est déjà dans la config, sa clé secrète sera tapée par le client à l'invite de wrangler.`,
    channel === 'brevo'
      ? `Compte Brevo du client, expéditeur ${settings.leadFrom} validé${settings.senderDomainAuthenticated ? ', domaine authentifié (DKIM, DMARC)' : " ; domaine non authentifié : Brevo réécrira l'adresse d'expéditeur"} ; clé API tapée par le client.`
      : channel === 'resend'
        ? `Compte Resend du client${settings.senderDomainAuthenticated ? ', domaine vérifié' : ", sans domaine vérifié : envoi possible seulement vers l'adresse du compte"} ; clé API tapée par le client.`
        : "Canal cf-email : le DNS du domaine doit être chez Cloudflare, avec Email Routing et l'adresse de destination vérifiée ; hors procédure standard.",
    'Livrable contrôlé (pnpm deliver controle) et recette locale passée (pnpm deliver recette --local).',
  ];

  const steps: PlanStep[] = [
    {
      id: 'projet-existe',
      title: 'Vérifier si le projet existe déjà',
      kind: 'api',
      display: `curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" ${CLOUDFLARE_API}/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/${project}`,
      note: 'réponse 404 : le projet est créé à l’étape suivante ; 200 : il est réutilisé.',
    },
    {
      id: 'projet',
      title: 'Créer le projet Pages (envoi direct)',
      kind: 'wrangler',
      display: `wrangler pages project create ${project} --production-branch ${PRODUCTION_BRANCH} --compatibility-date ${COMPATIBILITY_DATE}`,
      note: "un projet créé par envoi direct ne pourra pas être relié ensuite à un dépôt Git. Le sous-domaine en .pages.dev est lu dans la réponse : Cloudflare ajoute un suffixe si le nom est pris.",
    },
    {
      id: 'variables',
      title: 'Poser les variables en clair (modifiables ensuite dans le tableau de bord)',
      kind: 'api',
      display: `curl -s -X PATCH -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" ${CLOUDFLARE_API}/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/${project} --data ${shellQuote(JSON.stringify({ deployment_configs: { production: { env_vars: envVars } } }))}`,
      note: "pas de fichier wrangler.toml : il deviendrait la source de vérité et figerait ces champs dans le tableau de bord. D'après la documentation de l'API, une variable se supprime en mettant sa clé à null ; que les clés absentes (les secrets) restent intactes est à confirmer au premier déploiement réel.",
    },
    ...sources.map(
      (secret): PlanStep => ({
        id: `secret-${secret.name}`,
        title: `Secret ${secret.name} (${secret.source})`,
        kind: 'wrangler',
        display: `wrangler pages secret put ${secret.name} --project-name ${project}`,
        note:
          secret.name === 'TURNSTILE_SECRET_KEY'
            ? 'le client colle la clé secrète du widget Turnstile à l’invite'
            : secret.name === 'BREVO_API_KEY' || secret.name === 'RESEND_API_KEY'
              ? 'le client colle sa clé API à l’invite ; elle n’est ni affichée ni conservée ici'
              : secret.name === 'IP_SALT'
                ? '32 octets aléatoires générés par l’outil, jamais affichés'
                : secret.name === 'WEBHOOK_SECRET'
                  ? 'clé partagée avec l’outil qui reçoit le webhook, tapée par le client'
                  : 'adresse de l’application Apps Script, traitée comme un secret',
      }),
    ),
    {
      id: 'deploiement',
      title: 'Envoyer le livrable (dist et functions)',
      kind: 'wrangler',
      display: `cd <dossier du client>/livrable && wrangler pages deploy dist --project-name ${project} --branch ${PRODUCTION_BRANCH} --commit-dirty=true --commit-message "livrable <empreinte>"`,
      note: 'wrangler lit functions/ dans le dossier courant ; la Function est déjà regroupée en un seul fichier.',
    },
    {
      id: 'domaine',
      title: `Associer ${host} au projet`,
      kind: 'api',
      display: `curl -s -X POST -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" ${CLOUDFLARE_API}/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/${project}/domains --data '{"name":"${host}"}'`,
      note: 'avant le CNAME : un CNAME posé sans cette association donne une erreur 522.',
    },
    {
      id: 'dns',
      title: `CNAME chez ${dns}`,
      kind: 'client',
      display: `${host}  CNAME  <sous-domaine du projet>.pages.dev`,
      note: 'enregistrement posé par le client chez son hébergeur DNS, après l’association ; si la zone a des enregistrements CAA, ils doivent autoriser les autorités de certification de Cloudflare.',
    },
    {
      id: 'domaine-actif',
      title: 'Attendre l’activation du domaine et du certificat',
      kind: 'controle',
      display: `curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" ${CLOUDFLARE_API}/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/${project}/domains/${host}`,
      note: 'statut « active » attendu.',
    },
    {
      id: 'recette',
      title: 'Recette en ligne',
      kind: 'controle',
      display: `pnpm deliver recette --client ${config.clientId} --url https://${host}`,
      note: 'ajouter --envoi-test pour une vraie demande de test, avec l’accord du client.',
    },
  ];

  const rateLimiting = [
    "Constat (documentation Cloudflare lue le 10/12/2026) : la liaison de limitation de débit (ratelimits), disponible pour les Workers, ne figure ni dans les liaisons des Pages Functions ni dans les clés de configuration d'un projet Pages ; /api/lead n'a donc pas de limite côté Function.",
    "Les règles de limitation de débit du WAF existent en offre gratuite (1 règle, par IP, période de 10 s, blocage de 10 s, condition sur le chemin seulement), mais elles s'appliquent à une zone : avec un DNS hors de Cloudflare (CNAME), les requêtes ne passent pas par une zone du client.",
    onCloudflareDns
      ? `DNS chez Cloudflare : règle possible sur la zone, avec l'accord du client et un jeton qui peut modifier les règles WAF de la zone (le jeton Pages ne le peut pas). Tableau de bord : zone > Sécurité > WAF > Règles de limitation de débit > Créer : chemin d'URI égal à /api/lead ; mêmes caractéristiques : IP ; au-delà de 3 requêtes par 10 secondes ; action : bloquer pendant 10 secondes. Requête équivalente (non exécutée par l'outil) : POST ${CLOUDFLARE_API}/zones/<identifiant de zone>/rulesets/<ruleset de la phase http_ratelimit>/rules avec {"description":"Limite /api/lead","expression":"(http.request.uri.path eq \\"/api/lead\\")","action":"block","ratelimit":{"characteristics":["cf.colo.id","ip.src"],"period":10,"requests_per_period":3,"mitigation_timeout":10}}. Elle freine les rafales, elle ne protège pas un quota journalier.`
      : `DNS chez ${dns} : pas de règle WAF possible sans déplacer la zone chez Cloudflare. Protections en place : Turnstile (un jeton par envoi, vérifié côté serveur), taille de requête limitée, origine contrôlée. Le quota d'envoi du compte ${channel === 'brevo' ? 'Brevo' : channel} borne les emails envoyés : à surveiller dans ses statistiques.`,
    "Limite réelle par Function : demande une évolution du code (par exemple une liaison de service vers un Worker qui utilise ratelimits, ou un Durable Object) ; hors de cet outil.",
  ];

  const warnings: string[] = [];
  if (client.fictitious.length > 0) warnings.push(`Client fictif (${client.fictitious.join(', ')}) : le mode réel est refusé.`);
  if (config.leads.confirmationToProspect) warnings.push("Confirmation au visiteur activée : chaque demande envoie aussi un email à l'adresse saisie, non vérifiée.");
  return { project, host, vars: plain, secrets: sources, prerequisites, steps, rateLimiting, warnings };
}

export function renderPlan(client: LoadedClient, plan: DeployPlan, mode: 'a-blanc' | 'reel'): string {
  const lines = [
    `# Mise en ligne de « ${client.config.brand.name} » (${client.config.clientId}) ${mode === 'a-blanc' ? 'à blanc' : ''}`.trim(),
    '',
    mode === 'a-blanc' ? "Rien n'a été exécuté : voici exactement ce que ferait le mode réel (pnpm deliver deploiement --client <id> --reel)." : 'Mode réel.',
    '',
    `Projet Pages : ${plan.project}. Adresse : https://${plan.host}.`,
    '',
    '## Préalables',
    '',
    ...plan.prerequisites.map((item) => `- ${item}`),
    '',
    '## Étapes',
    '',
  ];
  plan.steps.forEach((step, index) => {
    lines.push(`${index + 1}. ${step.title} (${step.kind === 'client' ? 'action du client' : step.kind === 'controle' ? 'vérification' : step.kind === 'api' ? 'API Cloudflare' : 'wrangler'})`, '', '```sh', step.display, '```', '');
    if (step.note) lines.push(`   ${step.note}`, '');
  });
  lines.push('## Variables en clair', '', ...Object.keys(plan.vars).map((name) => `- ${name}`), '', '## Secrets', '', ...plan.secrets.map((secret) => `- ${secret.name} : ${secret.source}`), '');
  lines.push('## Limitation de débit de /api/lead', '', ...plan.rateLimiting.map((item) => `- ${item}`), '');
  if (plan.warnings.length > 0) lines.push('## Points d’attention', '', ...plan.warnings.map((item) => `- ${item}`), '');
  lines.push('## Après la remise', '', "Le client révoque le jeton d'API (Mon profil > Jetons d'API > Révoquer) dès la remise faite : voir remise/revocation.md.", '');
  return typographyMarkdown(lines.join('\n'));
}

/** What the real mode talks to. Built only after every condition and the typed confirmation. */
export interface Gateway {
  api(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<{ status: number; body: unknown }>;
  /** Runs wrangler. `stdin`: value piped to it (never an argument); `interactive`: the client types at its prompt. */
  wrangler(args: readonly string[], options: { cwd: string; stdin?: string; interactive?: boolean }): Promise<number>;
}

export interface RealDeployState {
  real: boolean;
  fictitious: readonly string[];
  /** Digest of the deliverable on disk, of its manifest, and of the last successful check. */
  livrable: { current: string | null; manifest: string | null; checked: string | null };
  source: string | null;
  acceptance: boolean;
  env: Readonly<Record<string, string | undefined>>;
  project: string;
}

/**
 * Every condition of the real mode, checked before anything is created: the flag, a real client,
 * a deliverable identical to the one checked, the bench, the token in the environment, a terminal
 * and the typed confirmation. Throws a `DeliverError` at the first one missing.
 */
export async function authorizeRealDeploy(state: RealDeployState, io: Context['io']): Promise<void> {
  if (!state.real) throw new DeliverError('Mode réel non demandé : sans --reel, rien n’est exécuté.', EXIT.refused);
  if (state.fictitious.length > 0) throw new DeliverError(`Client fictif (${state.fictitious.join(', ')}) : aucun déploiement réel.`, EXIT.refused);
  const { current, manifest, checked } = state.livrable;
  if (!current || current !== manifest) throw new DeliverError('Livrable absent ou modifié depuis le build : pnpm deliver build puis controle.', EXIT.refused);
  if (checked !== current) throw new DeliverError('Ce livrable n’a pas passé le contrôle : pnpm deliver controle.', EXIT.refused);
  if (!state.source || state.source.endsWith('-modifie')) throw new DeliverError('Livrable construit depuis un code non commité : commitez, puis relancez build et controle.', EXIT.refused);
  if (!state.acceptance) throw new DeliverError("Pas de banc d'acceptation valable pour cette config : pnpm deliver acceptation.", EXIT.refused);
  const missing = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'].filter((name) => !state.env[name]?.trim());
  if (missing.length > 0) throw new DeliverError(`Variables d'environnement manquantes : ${missing.join(', ')} (le jeton ne se passe jamais en argument).`);
  if (!io.interactive) throw new DeliverError('Le mode réel exige une confirmation tapée dans un terminal : rien n’est fait.');
  const phrase = `deployer ${state.project}`;
  const answer = await io.ask(`Mise en ligne réelle sur le compte Cloudflare du client. Tapez « ${phrase} » pour confirmer : `);
  if ((answer ?? '').trim() !== phrase) throw new DeliverError('Confirmation incorrecte : rien n’est fait.', EXIT.refused);
}

/** The real gateway: wrangler in a child process, the Cloudflare API with the token of the environment. */
export function realGateway(env: Readonly<Record<string, string | undefined>>, wranglerBin: string): Gateway {
  const token = env.CLOUDFLARE_API_TOKEN ?? '';
  return {
    async api(method, path, body) {
      const response = await fetch(`${CLOUDFLARE_API}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(30_000),
      });
      return { status: response.status, body: (await response.json().catch(() => null)) as unknown };
    },
    wrangler(args, options) {
      return new Promise((done, fail) => {
        const childEnv: Record<string, string> = {};
        for (const [key, value] of Object.entries(env)) if (value !== undefined) childEnv[key] = value;
        childEnv.WRANGLER_SEND_METRICS = 'false';
        const child = spawn(process.execPath, [wranglerBin, ...args], {
          cwd: options.cwd,
          env: childEnv,
          stdio: [options.interactive ? 'inherit' : 'pipe', 'inherit', 'inherit'],
        });
        if (!options.interactive) child.stdin?.end(options.stdin ?? '');
        child.on('error', fail);
        child.on('close', (code) => done(code ?? 1));
      });
    },
  };
}

export interface ExecutionLog {
  step: string;
  ok: boolean;
  detail: string;
}

/**
 * Runs the plan through a gateway, stopping at the first failure. `log` receives each step as it is
 * done, so that a failure still says what was done before it.
 */
export async function executePlan(
  plan: DeployPlan,
  gateway: Gateway,
  context: { accountId: string; livrable: string; sheetUrl: string | null; digest: string; say: (line: string) => void },
  log: ExecutionLog[] = [],
): Promise<ExecutionLog[]> {
  const base = `/accounts/${context.accountId}/pages/projects/${plan.project}`;
  const step = (id: string, ok: boolean, detail: string): void => {
    log.push({ step: id, ok, detail });
    context.say(`${ok ? 'ok   ' : 'ÉCHEC'}  ${id} : ${detail}`);
    if (!ok) throw new DeliverError(`Mise en ligne arrêtée à l'étape « ${id} » : ${detail}`, EXIT.refused);
  };
  const existing = await gateway.api('GET', base);
  if (existing.status === 404) {
    const code = await gateway.wrangler(['pages', 'project', 'create', plan.project, '--production-branch', PRODUCTION_BRANCH, '--compatibility-date', COMPATIBILITY_DATE], { cwd: context.livrable });
    step('projet', code === 0, code === 0 ? 'projet créé' : `wrangler a échoué (code ${code})`);
  } else step('projet', existing.status === 200, existing.status === 200 ? 'projet existant réutilisé' : `réponse ${existing.status}`);
  const project = await gateway.api('GET', base);
  const subdomain = String((project.body as { result?: { subdomain?: unknown } } | null)?.result?.subdomain ?? '');
  const envVars = Object.fromEntries(Object.entries(plan.vars).map(([key, value]) => [key, { type: 'plain_text', value }]));
  const patched = await gateway.api('PATCH', base, { deployment_configs: { production: { env_vars: envVars } } });
  step('variables', patched.status === 200, `${Object.keys(plan.vars).length} variables (réponse ${patched.status})`);
  for (const secret of plan.secrets) {
    const args = ['pages', 'secret', 'put', secret.name, '--project-name', plan.project];
    let code: number;
    if (secret.name === 'IP_SALT') code = await gateway.wrangler(args, { cwd: context.livrable, stdin: randomBytes(32).toString('hex') });
    else if (secret.name === 'SHEET_URL') code = await gateway.wrangler(args, { cwd: context.livrable, stdin: context.sheetUrl ?? '' });
    else {
      context.say(`Le client tape maintenant ${secret.name} à l'invite de wrangler (${secret.source}).`);
      code = await gateway.wrangler(args, { cwd: context.livrable, interactive: true });
    }
    step(`secret-${secret.name}`, code === 0, code === 0 ? 'posé' : `wrangler a échoué (code ${code})`);
  }
  const deployed = await gateway.wrangler(['pages', 'deploy', 'dist', '--project-name', plan.project, '--branch', PRODUCTION_BRANCH, '--commit-dirty=true', '--commit-message', `livrable ${context.digest.slice(0, 12)}`], { cwd: context.livrable });
  step('deploiement', deployed === 0, deployed === 0 ? `livrable ${context.digest.slice(0, 12)} envoyé` : `wrangler a échoué (code ${deployed})`);
  const domains = await gateway.api('GET', `${base}/domains`);
  const known = ((domains.body as { result?: { name?: string }[] } | null)?.result ?? []).some((domain) => domain.name === plan.host);
  if (!known) {
    const added = await gateway.api('POST', `${base}/domains`, { name: plan.host });
    step('domaine', added.status === 200, `${plan.host} associé (réponse ${added.status})`);
  } else step('domaine', true, `${plan.host} déjà associé`);
  const status = await gateway.api('GET', `${base}/domains/${plan.host}`);
  const state = String((status.body as { result?: { status?: unknown } } | null)?.result?.status ?? 'inconnu');
  log.push({ step: 'dns', ok: true, detail: `CNAME ${plan.host} -> ${subdomain || '<sous-domaine du projet>'} à poser par le client ; statut du domaine : ${state}` });
  context.say(`Au client : CNAME ${plan.host} -> ${subdomain || '<sous-domaine du projet>'} chez son hébergeur DNS. Statut actuel du domaine : ${state}.`);
  return log;
}

export interface DeployOptions {
  clientId: string;
  project?: string;
  real: boolean;
  command: string;
}

export interface DeployDependencies {
  /** Called only after every condition of the real mode and the typed confirmation. */
  createGateway(env: Readonly<Record<string, string | undefined>>): Gateway;
}

/** `pnpm deliver deploiement --client <id> [--projet <nom>] [--reel]` */
export async function runDeploy(ctx: Context, options: DeployOptions, deps: DeployDependencies): Promise<number> {
  const client = loadClient(ctx, options.clientId);
  const { paths, config } = client;
  const project = options.project?.trim() || defaultProjectName(config.clientId);
  if (!PROJECT_NAME.test(project)) throw new DeliverError(`Nom de projet Pages invalide : « ${project} » (minuscules, chiffres, tirets, 58 caractères au plus).`);
  const plan = buildPlan(client, project);
  const reportPath = join(paths.reports, options.real ? 'deploiement.md' : 'deploiement-a-blanc.md');

  if (!options.real) {
    writeText(reportPath, renderPlan(client, plan, 'a-blanc'));
    ctx.io.say(`Mise en ligne À BLANC de « ${config.clientId} » : rien n'est exécuté, rien n'est envoyé.`);
    plan.steps.forEach((step, index) => {
      ctx.io.say(`${index + 1}. ${step.title}`);
      ctx.io.raw(`   ${step.display}`);
    });
    for (const warning of plan.warnings) ctx.io.say(`attention : ${warning}`);
    ctx.io.say(`Plan complet (préalables, secrets, limitation de débit) : ${reportPath}`);
    ctx.io.say('Mode réel : même commande avec --reel, CLOUDFLARE_API_TOKEN et CLOUDFLARE_ACCOUNT_ID dans l’environnement, puis la phrase de confirmation.');
    record(ctx, paths, { step: 'deploiement', command: options.command, outcome: 'a-blanc', summary: `Plan de mise en ligne affiché (projet ${project}), rien d'exécuté.`, data: { project, steps: plan.steps.length } });
    return EXIT.ok;
  }

  const manifest = readManifest(paths);
  const current = manifest ? livrableDigest(paths) : null;
  const control = lastEntry(client.journal, 'controle');
  try {
    await authorizeRealDeploy(
      {
        real: options.real,
        fictitious: client.fictitious,
        livrable: { current, manifest: manifest?.livrableSha256 ?? null, checked: control?.outcome === 'ok' ? ((control.data?.livrableSha256 as string | undefined) ?? null) : null },
        source: manifest?.source ?? null,
        acceptance: currentAcceptance(client) !== null,
        env: ctx.env,
        project,
      },
      ctx.io,
    );
  } catch (error) {
    if (error instanceof DeliverError) {
      record(ctx, paths, { step: 'deploiement', command: options.command, outcome: 'refus', summary: `Mode réel refusé : ${error.message}`, data: { project } });
    }
    throw error;
  }
  writeText(reportPath, renderPlan(client, plan, 'reel'));
  const gateway = deps.createGateway(ctx.env);
  const log: ExecutionLog[] = [];
  try {
    await executePlan(
      plan,
      gateway,
      {
        accountId: ctx.env.CLOUDFLARE_ACCOUNT_ID ?? '',
        livrable: paths.livrable,
        sheetUrl: config.leads.sheet?.url ?? null,
        digest: current ?? '',
        say: (line) => ctx.io.say(line),
      },
      log,
    );
  } catch (error) {
    const done = log.filter((item) => item.ok).map((item) => item.step);
    record(ctx, paths, { step: 'deploiement', command: options.command, outcome: 'echec', summary: error instanceof Error ? error.message : String(error), data: { project, livrableSha256: current, done } });
    throw error;
  }
  record(ctx, paths, {
    step: 'deploiement',
    command: options.command,
    outcome: 'ok',
    summary: `Livrable envoyé sur le projet ${project} ; domaine ${config.domain.host} associé, CNAME à poser par le client.`,
    data: { project, livrableSha256: current, host: config.domain.host, steps: log.map((item) => item.step) },
  });
  ctx.io.say(`Mise en ligne faite. Prochaine étape, une fois le domaine actif : pnpm deliver recette --client ${config.clientId} --url https://${config.domain.host}`);
  return EXIT.ok;
}
