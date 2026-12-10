/**
 * One key per job, least privilege. Before a job runs, every environment variable that looks like a
 * secret is removed, except the ones the job declares. A job that reads untrusted web content
 * (enrich, audit, demo) never declares a sending key, and a check refuses to start it if one is left.
 */

/** Names that look like credentials. */
const SECRET_NAME = /KEY|TOKEN|SECRET|PASSW|CREDENTIAL|AUTH|COOKIE|SESSION/i;

/** Credentials that can send email or change an account: never present in a job that reads the web. */
const SENDING_SECRET = /SMARTLEAD|BREVO|RESEND|CLOUDFLARE|^CF_|WRANGLER|SMTP|MAILGUN|SENDGRID/i;

export class SecretPolicyError extends Error {
  override name = 'SecretPolicyError';
}

export function isSecretName(name: string): boolean {
  return SECRET_NAME.test(name);
}

export function isSendingSecretName(name: string): boolean {
  return SENDING_SECRET.test(name) && SECRET_NAME.test(name);
}

/** A copy of `env` keeping only the secrets in `allowed`. */
export function envForJob(
  allowed: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) continue;
    if (isSecretName(name) && !allowed.includes(name)) continue;
    out[name] = value;
  }
  return out;
}

/** Removes, from the live process environment, every secret the job does not declare. */
export function scrubProcessEnv(allowed: readonly string[], env: Record<string, string | undefined> = process.env): string[] {
  const removed: string[] = [];
  for (const name of Object.keys(env)) {
    if (isSecretName(name) && !allowed.includes(name)) {
      delete env[name];
      removed.push(name);
    }
  }
  return removed;
}

/** Refuses to run a job that reads untrusted content if a sending credential is in reach. */
export function assertNoSendingSecret(env: Readonly<Record<string, string | undefined>>, job: string): void {
  const found = Object.keys(env).filter((name) => env[name] !== undefined && isSendingSecretName(name));
  if (found.length > 0) {
    throw new SecretPolicyError(`Le job ${job} lit du contenu web non fiable : aucune clé d'envoi ne doit être présente (${found.join(', ')}).`);
  }
}
