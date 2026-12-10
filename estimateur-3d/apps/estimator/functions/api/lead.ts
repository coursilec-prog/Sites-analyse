/**
 * Pages Function for `/api/lead`. All the logic lives in `@e3d/lead`; the variables and
 * secrets it needs are listed in that package's README.
 */
import { createPagesHandlers } from '@e3d/lead';

const handlers = createPagesHandlers();

export const onRequestPost = handlers.onRequestPost;
export const onRequestOptions = handlers.onRequestOptions;
/** Every other method: 405. */
export const onRequest = handlers.onRequest;
