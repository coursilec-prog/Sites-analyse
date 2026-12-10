import { describe, expect, it, vi } from 'vitest';
import * as entry from '../functions/api/lead';
import { createPagesHandlers } from '../src/index';
import { assetsServing, estimatorFile, loadDemo, pageLead, withConfirmation } from './estimator';
import { createFetchMock, makeContext, makeEnv, makeRequest, makeSubmission } from './fixtures';

describe('Pages Function entry', () => {
  it('exports the handlers Pages looks for', () => {
    expect(Object.keys(entry).sort()).toEqual(['onRequest', 'onRequestOptions', 'onRequestPost']);
    for (const handler of Object.values(entry)) expect(typeof handler).toBe('function');
  });

  it('answers 405 on GET through the real entry file, without any network call', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network in tests'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const response = await entry.onRequest({
      request: makeRequest(undefined, { method: 'GET' }),
      env: makeEnv(),
      waitUntil: () => undefined,
    });
    expect(response.status).toBe(405);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('passes the request, the environment and waitUntil to handleLead', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const net = createFetchMock();
    const pending: Promise<unknown>[] = [];
    const { fetch, now, timeouts } = makeContext(net.fetch);
    const handlers = createPagesHandlers({ fetch, now, timeouts });
    const demo = withConfirmation(loadDemo());
    const response = await handlers.onRequestPost({
      request: makeRequest(makeSubmission({ lead: pageLead(demo) })),
      env: makeEnv({ CONFIRMATION_TO_PROSPECT: 'true', ASSETS: assetsServing(estimatorFile(demo)) }),
      waitUntil: (promise) => void pending.push(promise),
    });
    expect(response.status).toBe(200);
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(net.to('brevo')).toHaveLength(2);
    vi.restoreAllMocks();
  });
});
