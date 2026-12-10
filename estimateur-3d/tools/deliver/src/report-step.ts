/**
 * Step 7: report at seven days, from the files given and nothing else. No service is called; a
 * figure that no input gives stays an empty cell. The statistics come from the client (export of
 * Cloudflare Web Analytics or of its own tool), the number of requests is declared by the client,
 * the performance of its site comes from a Lighthouse or PageSpeed Insights result file.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadClient, record } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { readJsonFile, writeText } from './files';
import { lastEntry } from './journal';
import { addDays, daysBetween, frenchDate, isIsoDate, markdownTable, parisDate, typographyMarkdown } from './text';

export interface Statistics {
  source: string;
  from: string | null;
  to: string | null;
  visits: number | null;
  pageViews: number | null;
}

export interface Performance {
  source: string;
  url: string | null;
  measuredAt: string | null;
  score: number | null;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
  /** Field data only (PageSpeed Insights, real visitors). */
  inpMs: number | null;
}

/** Thresholds of a good experience (Core Web Vitals), and the lab proxy of responsiveness. */
export const BUDGETS = { lcpMs: 2500, cls: 0.1, inpMs: 200, tbtMs: 200 } as const;

function count(value: unknown, what: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).replace(/[\s  ]/g, ''));
  if (!Number.isInteger(number) || number < 0) throw new DeliverError(`${what} : nombre entier positif attendu, pas « ${String(value)} ».`);
  return number;
}

/** JSON `{ source, from, to, visits, pageViews, days: [{ date, visits, pageViews }] }` or CSV with a header line. */
export function parseStatistics(text: string, fileName: string): Statistics {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(trimmed) as Record<string, unknown>;
    } catch (error) {
      throw new DeliverError(`Statistiques : JSON invalide (${fileName}) : ${error instanceof Error ? error.message : String(error)}`);
    }
    const days = Array.isArray(data.days) ? (data.days as Record<string, unknown>[]) : [];
    const sum = (key: 'visits' | 'pageViews'): number | null => {
      const values = days.map((day, index) => count(day[key], `statistiques, jour ${index + 1}, ${key}`)).filter((value): value is number => value !== null);
      return values.length > 0 ? values.reduce((total, value) => total + value, 0) : null;
    };
    const dates = days.map((day) => String(day.date ?? '')).filter(isIsoDate).sort();
    for (const key of ['from', 'to'] as const) if (data[key] !== undefined && !isIsoDate(data[key])) throw new DeliverError(`Statistiques : « ${key} » doit être une date AAAA-MM-JJ.`);
    return {
      source: typeof data.source === 'string' && data.source.trim() ? data.source.trim() : fileName,
      from: (data.from as string | undefined) ?? dates[0] ?? null,
      to: (data.to as string | undefined) ?? dates[dates.length - 1] ?? null,
      visits: count(data.visits, 'statistiques, visits') ?? sum('visits'),
      pageViews: count(data.pageViews, 'statistiques, pageViews') ?? sum('pageViews'),
    };
  }
  const lines = trimmed.split(/\r?\n/).filter((line) => line.trim() !== '');
  const separator = (lines[0] ?? '').includes(';') ? ';' : ',';
  const headers = (lines[0] ?? '').split(separator).map((header) => header.trim().toLowerCase().replace(/^"|"$/g, ''));
  const column = (...names: string[]): number => headers.findIndex((header) => names.includes(header));
  const dateColumn = column('date', 'jour', 'day');
  const visitColumn = column('visites', 'visits', 'visitors', 'visiteurs');
  const viewColumn = column('pages vues', 'pageviews', 'page views', 'page_views', 'pages_vues');
  if (visitColumn < 0 && viewColumn < 0) throw new DeliverError(`Statistiques (${fileName}) : aucune colonne « visites » ni « pages vues » dans l'en-tête.`);
  let visits: number | null = null;
  let views: number | null = null;
  const dates: string[] = [];
  lines.slice(1).forEach((line, index) => {
    const cells = line.split(separator).map((cell) => cell.trim().replace(/^"|"$/g, ''));
    if (dateColumn >= 0 && isIsoDate(cells[dateColumn])) dates.push(cells[dateColumn] as string);
    const visit = visitColumn >= 0 ? count(cells[visitColumn], `statistiques, ligne ${index + 2}, visites`) : null;
    const view = viewColumn >= 0 ? count(cells[viewColumn], `statistiques, ligne ${index + 2}, pages vues`) : null;
    if (visit !== null) visits = (visits ?? 0) + visit;
    if (view !== null) views = (views ?? 0) + view;
  });
  dates.sort();
  return { source: fileName, from: dates[0] ?? null, to: dates[dates.length - 1] ?? null, visits, pageViews: views };
}

function numeric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** A Lighthouse report, or a PageSpeed Insights answer (which holds one, plus field data). */
export function parsePerformance(data: unknown, fileName: string): Performance {
  if (typeof data !== 'object' || data === null) throw new DeliverError(`Performance (${fileName}) : objet JSON attendu.`);
  const root = data as Record<string, unknown>;
  const lighthouse = (typeof root.lighthouseResult === 'object' && root.lighthouseResult !== null ? root.lighthouseResult : root) as Record<string, unknown>;
  const audits = (lighthouse.audits ?? {}) as Record<string, { numericValue?: unknown } | undefined>;
  const categories = (lighthouse.categories ?? {}) as Record<string, { score?: unknown } | undefined>;
  const field = ((root.loadingExperience as { metrics?: Record<string, { percentile?: unknown }> } | undefined)?.metrics ?? {}) as Record<string, { percentile?: unknown } | undefined>;
  if (!lighthouse.audits && !root.loadingExperience) throw new DeliverError(`Performance (${fileName}) : ni rapport Lighthouse (audits) ni réponse PageSpeed Insights.`);
  const score = numeric(categories.performance?.score);
  return {
    source: root.lighthouseResult ? 'PageSpeed Insights' : 'Lighthouse',
    url: typeof lighthouse.finalDisplayedUrl === 'string' ? lighthouse.finalDisplayedUrl : typeof lighthouse.finalUrl === 'string' ? lighthouse.finalUrl : typeof root.id === 'string' ? root.id : null,
    measuredAt: typeof lighthouse.fetchTime === 'string' ? lighthouse.fetchTime : typeof root.analysisUTCTimestamp === 'string' ? root.analysisUTCTimestamp : null,
    score: score === null ? null : Math.round(score * 100),
    lcpMs: numeric(audits['largest-contentful-paint']?.numericValue),
    cls: numeric(audits['cumulative-layout-shift']?.numericValue),
    tbtMs: numeric(audits['total-blocking-time']?.numericValue),
    inpMs: numeric(field.INTERACTION_TO_NEXT_PAINT?.percentile),
  };
}

const integer = (value: number | null): string => (value === null ? '' : new Intl.NumberFormat('fr-FR').format(value));
const verdict = (value: number | null, budget: number): string => (value === null ? '' : value <= budget ? 'bon' : 'à améliorer');

export interface ReportOptions {
  clientId: string;
  statistics?: string;
  leads?: string;
  performance?: string;
  date?: string;
  command: string;
}

/** `pnpm deliver bilan --client <id> [--statistiques <f>] [--demandes <n>] [--performance <f>] [--date <AAAA-MM-JJ>]` */
export async function runReport(ctx: Context, options: ReportOptions): Promise<number> {
  const client = loadClient(ctx, options.clientId);
  const { paths, config } = client;
  if (options.date !== undefined && !isIsoDate(options.date)) throw new DeliverError(`--date : date AAAA-MM-JJ attendue, pas « ${options.date} ».`);
  const today = options.date ?? client.today;
  const stats = options.statistics ? parseStatistics(readFileSync(resolve(ctx.cwd, options.statistics), 'utf8'), options.statistics) : null;
  const leads = options.leads !== undefined ? count(options.leads, '--demandes') : null;
  const performance = options.performance ? parsePerformance(readJsonFile(resolve(ctx.cwd, options.performance), 'Résultat de performance'), options.performance) : null;
  const live = lastEntry(client.journal, 'deploiement', ['ok']);
  const liveDate = live ? parisDate(new Date(live.at)) : null;
  const due = liveDate ? addDays(liveDate, 7) : null;
  const questionnaire = client.settings.answeredOn;
  const conversion = stats?.visits && leads !== null ? leads / stats.visits : null;
  const missing: string[] = [];
  if (!liveDate) missing.push('date de mise en ligne : aucune mise en ligne réelle au journal');
  if (!stats) missing.push('statistiques de visite : --statistiques <fichier> (export de Cloudflare Web Analytics ou de l’outil du client)');
  if (leads === null) missing.push('nombre de demandes reçues : --demandes <n>, compté par le client dans sa boîte');
  if (!performance) missing.push('performance du site du client : --performance <fichier> (rapport Lighthouse ou réponse PageSpeed Insights en JSON)');

  const rows: string[][] = [
    ['Mise en ligne', liveDate ? frenchDate(liveDate) : '', 'journal de livraison'],
    ['Bilan prévu (J+7)', due ? frenchDate(due) : '', 'journal de livraison'],
    ['Délai questionnaire → mise en ligne', liveDate ? `${daysBetween(questionnaire, liveDate)} jours` : '', 'journal de livraison'],
    ['Période des statistiques', stats?.from && stats.to ? `${frenchDate(stats.from)} au ${frenchDate(stats.to)}` : '', stats?.source ?? ''],
    ['Visites', integer(stats?.visits ?? null), stats?.source ?? ''],
    ['Pages vues', integer(stats?.pageViews ?? null), stats?.source ?? ''],
    ['Demandes reçues', integer(leads), leads === null ? '' : 'déclaré par le client'],
    ['Demandes par visite', conversion === null ? '' : `${(conversion * 100).toFixed(1).replace('.', ',')} %`, conversion === null ? '' : 'calculé : demandes / visites'],
    ['Performance (score)', performance?.score === null || !performance ? '' : `${performance.score} / 100`, performance?.source ?? ''],
    ['LCP', performance?.lcpMs == null ? '' : `${(performance.lcpMs / 1000).toFixed(1).replace('.', ',')} s (${verdict(performance.lcpMs, BUDGETS.lcpMs)}, seuil 2,5 s)`, performance?.source ?? ''],
    ['CLS', performance?.cls == null ? '' : `${performance.cls.toFixed(2).replace('.', ',')} (${verdict(performance.cls, BUDGETS.cls)}, seuil 0,1)`, performance?.source ?? ''],
    ['TBT (laboratoire)', performance?.tbtMs == null ? '' : `${Math.round(performance.tbtMs)} ms (${verdict(performance.tbtMs, BUDGETS.tbtMs)}, seuil 200 ms)`, performance?.source ?? ''],
    ['INP (visiteurs réels)', performance?.inpMs == null ? '' : `${Math.round(performance.inpMs)} ms (${verdict(performance.inpMs, BUDGETS.inpMs)}, seuil 200 ms)`, performance?.inpMs == null ? '' : 'PageSpeed Insights, données de terrain'],
  ];
  const parts = [
    `# Bilan à sept jours de « ${config.brand.name} » (${config.clientId})`,
    '',
    `Établi le ${frenchDate(today)} à partir des fichiers fournis, sans appel à un service. Une case vide est une donnée absente, jamais une estimation.`,
    '',
    markdownTable(['Indicateur', 'Valeur', 'Source'], rows),
    '',
  ];
  if (performance?.url) parts.push(`Page mesurée : ${performance.url}${performance.measuredAt ? `, le ${frenchDate(performance.measuredAt.slice(0, 10))}` : ''}.`, '');
  if (due && today < due) parts.push(`Attention : bilan établi avant J+7 (${frenchDate(due)}).`, '');
  if (missing.length > 0) parts.push('## Données absentes', '', ...missing.map((item) => `- ${item}`), '');
  const reportPath = join(paths.reports, 'bilan-j7.md');
  writeText(reportPath, typographyMarkdown(parts.join('\n')));
  for (const row of rows) ctx.io.say(`${row[0]} : ${row[1] || '—'}`);
  for (const item of missing) ctx.io.say(`absent : ${item}`);
  ctx.io.say(`Compte rendu : ${reportPath}`);
  record(ctx, paths, {
    step: 'bilan',
    command: options.command,
    outcome: 'ok',
    summary: `Bilan à sept jours : ${missing.length === 0 ? 'toutes les données fournies' : `${missing.length} donnée(s) absente(s)`}.`,
    data: {
      date: today,
      liveDate,
      visits: stats?.visits ?? null,
      leads,
      lcpMs: performance?.lcpMs ?? null,
      cls: performance?.cls ?? null,
      inpMs: performance?.inpMs ?? null,
      missing: missing.length,
    },
  });
  return EXIT.ok;
}
