/**
 * Pages Function entry for `/api/lead`. Copy this file as is to `functions/api/lead.ts`
 * of the Pages project (the estimator app, or the output of the deployment tool).
 * All the logic lives in `@e3d/lead`; variables and secrets are listed in its README.
 */
import { createPagesHandlers } from '@e3d/lead';

const handlers = createPagesHandlers();

export const onRequestPost = handlers.onRequestPost;
export const onRequestOptions = handlers.onRequestOptions;
/** Every other method: 405. */
export const onRequest = handlers.onRequest;
