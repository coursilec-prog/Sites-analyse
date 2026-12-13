/**
 * `video` (after `demo-build`, no LLM, nothing sent): films a journey of about 30 seconds on each built
 * demonstration, served on 127.0.0.1 only, and writes it next to the demonstration, in MP4 and in GIF,
 * without sound (`demos/<slug>/video/`). A demonstration that tries to reach anything outside its page
 * is not filmed.
 */
import { join } from 'node:path';
import { serveSite } from '../demo/serve';
import { encodeVideo, recordJourney, removeQuietly, VIDEO_PORT } from '../demo/video';
import { liveDemos } from './demo-build';
import type { JobDefinition } from './types';

export const videoJob: JobDefinition = {
  name: 'video',
  summary: 'Filme un parcours d’environ 30 s sur chaque démo construite, servie en local ; MP4 et GIF sans son dans demos/<slug>/video/.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const port = VIDEO_PORT + Number(process.env.E3D_PORT_OFFSET ?? '0');
    let filmed = 0;
    for (const row of liveDemos(ctx)) {
      const site = `demos/${row.slug}/site`;
      if (!ctx.store.exists(`${site}/d/${row.token}/index.html`)) {
        ctx.journal.count('videos_without_site');
        continue;
      }
      const outDir = `demos/${row.slug}/video`;
      if (ctx.store.exists(`${outDir}/parcours.mp4`) && !ctx.options.refresh) {
        ctx.journal.count('videos_kept');
        continue;
      }
      const work = `${outDir}/.enregistrement`;
      ctx.store.remove(work);
      const server = await serveSite(ctx.store.path(site), port);
      try {
        const recording = await recordJourney(`${server.origin}/d/${row.token}/`, ctx.store.path(work), ctx.clock.now());
        if (recording.external.length > 0) {
          ctx.journal.error(`requête hors de la page, démo non filmée : ${recording.external.slice(0, 3).join(', ')}`, row.slug);
          continue;
        }
        if (recording.errors.length > 0) ctx.journal.error(`erreur dans la page : ${recording.errors[0]}`, row.slug);
        await encodeVideo(recording, ctx.store.path(outDir));
        filmed += 1;
        ctx.journal.count('videos_recorded');
        ctx.log(`  ${row.slug} : ${join(outDir, 'parcours.mp4')}, ${join(outDir, 'parcours.gif')} (${recording.journeySeconds.toFixed(1)} s filmées)`);
      } catch (error) {
        ctx.journal.error(error instanceof Error ? error.message : String(error), row.slug);
      } finally {
        await server.close();
        ctx.store.remove(work);
      }
    }
    return { status: 'ok', summary: `${filmed} vidéo(s) enregistrée(s), sans son ; rien n’est envoyé.` };
  },
};
