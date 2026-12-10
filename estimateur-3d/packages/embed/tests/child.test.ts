import { afterEach, describe, expect, it } from 'vitest';
import { emitEmbedEvent, type EmbedChildHandle, initEmbedChild, isEmbedded } from '../src/index';

const HOST = 'https://www.client-fictif.example';

interface FakeOptions {
  search?: string;
  topLevel?: boolean;
  referrer?: string;
  ancestorOrigins?: string[];
  height?: number;
}

/** The few window features the child uses, with every postMessage to the parent recorded. */
function fakeWindow(options: FakeOptions = {}) {
  const posted: { message: any; targetOrigin: string }[] = [];
  const listeners = new Map<string, Set<(event: any) => void>>();
  const frames: (() => void)[] = [];
  const observers: (() => void)[] = [];
  const styles: Record<string, string> = {};
  const attributes: Record<string, string> = {};
  let height = options.height ?? 900;

  const style = { setProperty: (name: string, value: string) => void (styles[name] = value) };
  const parent = {
    postMessage: (message: unknown, targetOrigin: string) => void posted.push({ message, targetOrigin }),
  };
  const win: any = {
    location: { search: options.search ?? '?embed=1', ancestorOrigins: options.ancestorOrigins },
    document: {
      referrer: options.referrer ?? '',
      documentElement: {
        style,
        setAttribute: (name: string, value: string) => void (attributes[name] = value),
        getBoundingClientRect: () => ({ height }),
      },
      body: { style: { setProperty: () => undefined } },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    addEventListener: (type: string, listener: (event: any) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)?.add(listener);
    },
    removeEventListener: (type: string, listener: (event: any) => void) => void listeners.get(type)?.delete(listener),
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
    cancelAnimationFrame: () => undefined,
    ResizeObserver: class {
      constructor(callback: () => void) {
        observers.push(callback);
      }
      observe(): void {}
      disconnect(): void {}
    },
  };
  win.parent = options.topLevel ? win : parent;

  return {
    win: win as Window,
    parent,
    posted,
    styles,
    attributes,
    /** The content changed size: ResizeObserver fires, then the animation frame runs. */
    resize(next: number): void {
      height = next;
      for (const callback of observers) callback();
      for (const callback of frames.splice(0)) callback();
    },
    message(origin: string, data: unknown, source: unknown = parent): void {
      for (const listener of listeners.get('message') ?? []) listener({ origin, data, source });
    },
  };
}

let handle: EmbedChildHandle | null = null;

afterEach(() => {
  handle?.destroy();
  handle = null;
});

describe('initEmbedChild', () => {
  it('does nothing outside embed mode', () => {
    for (const options of [{ search: '' }, { search: '?embed=0' }, { search: '?embed=1', topLevel: true }]) {
      const fake = fakeWindow({ ...options, ancestorOrigins: [HOST] });
      expect(isEmbedded(fake.win)).toBe(false);
      handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });
      expect(handle.embedded).toBe(false);
      fake.resize(1200);
      expect(fake.posted).toHaveLength(0);
      expect(fake.attributes['data-embed']).toBeUndefined();
      expect(emitEmbedEvent('e3d:step', { step: 'type' })).toBe(false);
    }
  });

  it('reports the height to the allowed parent origin, never to "*"', () => {
    const fake = fakeWindow({ ancestorOrigins: [HOST], height: 900.2 });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });

    expect(handle.embedded).toBe(true);
    expect(handle.parentOrigin()).toBe(HOST);
    expect(fake.attributes['data-embed']).toBe('1');
    expect(fake.styles.height).toBe('auto');
    expect(fake.posted).toEqual([{ message: { type: 'e3d:resize', height: 901 }, targetOrigin: HOST }]);

    fake.resize(1500);
    fake.resize(1500);
    fake.resize(640);
    expect(fake.posted.map((entry) => entry.message.height)).toEqual([901, 1500, 640]);
    for (const entry of fake.posted) {
      expect(entry.targetOrigin).toBe(HOST);
      expect(entry.targetOrigin).not.toBe('*');
    }
  });

  it('falls back to the referrer when ancestorOrigins is not available (Firefox)', () => {
    const fake = fakeWindow({ referrer: `${HOST}/devis/pergola?x=1` });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });
    expect(fake.posted).toEqual([{ message: { type: 'e3d:resize', height: 900 }, targetOrigin: HOST }]);
  });

  it('sends nothing at all when the parent is not an allowed origin', () => {
    const fake = fakeWindow({ ancestorOrigins: ['https://site-pirate.example'], referrer: 'https://site-pirate.example/' });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });

    fake.resize(1500);
    handle.refresh();
    expect(emitEmbedEvent('e3d:step', { step: 'type' })).toBe(true);
    fake.message('https://site-pirate.example', { type: 'e3d:hello' });
    fake.resize(1800);

    expect(handle.parentOrigin()).toBeNull();
    expect(fake.posted).toHaveLength(0);
  });

  it('learns the parent origin from the hello of embed.js, if it is allowed and comes from the parent window', () => {
    const fake = fakeWindow();
    handle = initEmbedChild({ allowedParentOrigins: [HOST, 'https://*.filesusr.com'], win: fake.win });
    expect(fake.posted).toHaveLength(0);

    // Right origin, wrong window; wrong message; wrong origin: all ignored.
    fake.message(HOST, { type: 'e3d:hello' }, {});
    fake.message(HOST, { type: 'e3d:resize', height: 1 });
    fake.message(HOST, 'e3d:hello');
    fake.message('https://pirate-filesusr.com', { type: 'e3d:hello' });
    expect(handle.parentOrigin()).toBeNull();
    expect(fake.posted).toHaveLength(0);

    fake.message('https://abc-123.filesusr.com', { type: 'e3d:hello' });
    expect(handle.parentOrigin()).toBe('https://abc-123.filesusr.com');
    expect(fake.posted).toEqual([
      { message: { type: 'e3d:resize', height: 900 }, targetOrigin: 'https://abc-123.filesusr.com' },
    ]);
    expect(fake.styles['overflow-y']).toBe('hidden');
  });

  it('accepts a custom measure and ignores a meaningless height', () => {
    let value = 0;
    const fake = fakeWindow({ ancestorOrigins: [HOST] });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win, measure: () => value });
    expect(fake.posted).toHaveLength(0);
    value = Number.NaN;
    handle.refresh();
    value = 432.1;
    handle.refresh();
    expect(fake.posted.map((entry) => entry.message.height)).toEqual([433]);
  });

  it('stops reporting after destroy', () => {
    const fake = fakeWindow({ ancestorOrigins: [HOST] });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });
    handle.destroy();
    fake.message(HOST, { type: 'e3d:hello' });
    expect(fake.posted).toHaveLength(1);
    expect(emitEmbedEvent('e3d:lead-sent')).toBe(false);
  });
});

describe('emitEmbedEvent', () => {
  it('sends the two known events to the parent origin, without personal data', () => {
    const fake = fakeWindow({ ancestorOrigins: [HOST] });
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });
    fake.posted.length = 0;

    expect(emitEmbedEvent('e3d:step', { step: 'contact', index: 4, email: 'camille@prospect.example', phone: '06 39 98 01 23' })).toBe(true);
    expect(emitEmbedEvent('e3d:lead-sent', { trade: 'pergola' })).toBe(true);
    expect(emitEmbedEvent('e3d:resize' as never, { height: 99999 } as never)).toBe(false);

    expect(fake.posted).toEqual([
      { message: { type: 'e3d:step', detail: { step: 'contact', index: 4 } }, targetOrigin: HOST },
      { message: { type: 'e3d:lead-sent', detail: { trade: 'pergola' } }, targetOrigin: HOST },
    ]);
  });

  it('queues events until the parent is known, then flushes them in order', () => {
    const fake = fakeWindow();
    handle = initEmbedChild({ allowedParentOrigins: [HOST], win: fake.win });

    expect(emitEmbedEvent('e3d:step', { step: 'type', index: 1 })).toBe(true);
    expect(emitEmbedEvent('e3d:step', { step: 'dimensions', index: 2 })).toBe(true);
    expect(fake.posted).toHaveLength(0);

    fake.message(HOST, { type: 'e3d:hello' });
    expect(fake.posted.map((entry) => [entry.message.type, entry.targetOrigin])).toEqual([
      ['e3d:resize', HOST],
      ['e3d:step', HOST],
      ['e3d:step', HOST],
    ]);
  });
});
