import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MIN_HEIGHT,
  matchOrigin,
  MAX_HEIGHT,
  parseMinHeight,
  readEmbedEvent,
  readResizeHeight,
  sanitizeDetail,
  scrubDetail,
} from '../src/index';
import { originOf, pickParentOrigin } from '../src/protocol';

describe('readResizeHeight', () => {
  it('accepts only { type: "e3d:resize", height: <finite positive number> }', () => {
    expect(readResizeHeight({ type: 'e3d:resize', height: 812 }, 600)).toBe(812);
    expect(readResizeHeight({ type: 'e3d:resize', height: 812.2 }, 600)).toBe(813);

    const rejected: unknown[] = [
      null,
      undefined,
      'e3d:resize',
      42,
      [],
      [{ type: 'e3d:resize', height: 900 }],
      {},
      { height: 900 },
      { type: 'resize', height: 900 },
      { type: 'E3D:RESIZE', height: 900 },
      { type: 'e3d:resize' },
      { type: 'e3d:resize', height: '900' },
      { type: 'e3d:resize', height: '900px' },
      { type: 'e3d:resize', height: Number.NaN },
      { type: 'e3d:resize', height: Number.POSITIVE_INFINITY },
      { type: 'e3d:resize', height: 0 },
      { type: 'e3d:resize', height: -500 },
      { type: 'e3d:resize', height: null },
      { type: 'e3d:resize', height: { valueOf: () => 900 } },
      { type: 'e3d:step', height: 900 },
    ];
    for (const data of rejected) expect(readResizeHeight(data, 600)).toBeNull();
  });

  it('clamps the height between the minimum and the maximum', () => {
    expect(readResizeHeight({ type: 'e3d:resize', height: 120 }, 600)).toBe(600);
    expect(readResizeHeight({ type: 'e3d:resize', height: 1e9 }, 600)).toBe(MAX_HEIGHT);
    expect(readResizeHeight({ type: 'e3d:resize', height: 5000 }, 600, 3000)).toBe(3000);
    expect(readResizeHeight({ type: 'e3d:resize', height: MAX_HEIGHT }, 600)).toBe(MAX_HEIGHT);
  });
});

describe('parseMinHeight', () => {
  it('reads data-min-height, with bounds and a default', () => {
    expect(parseMinHeight('720')).toBe(720);
    expect(parseMinHeight(' 480.4 ')).toBe(480);
    for (const value of [null, undefined, '', '  ', 'abc', '12', '-600', '1e9', 'NaN', '600px']) {
      expect(parseMinHeight(value)).toBe(DEFAULT_MIN_HEIGHT);
    }
    expect(parseMinHeight('abc', 400)).toBe(400);
  });
});

describe('matchOrigin', () => {
  const allowed = ['https://www.client-fictif.example', 'https://*.filesusr.com', 'http://127.0.0.1:5321'];

  it('accepts exact origins only', () => {
    expect(matchOrigin('https://www.client-fictif.example', allowed)).toBe(true);
    expect(matchOrigin('http://127.0.0.1:5321', allowed)).toBe(true);
    expect(matchOrigin('https://WWW.Client-Fictif.example/', ['https://WWW.Client-Fictif.example/'])).toBe(false);
    expect(matchOrigin('https://www.client-fictif.example', ['https://WWW.Client-Fictif.example/'])).toBe(true);

    for (const origin of [
      'http://www.client-fictif.example',
      'https://client-fictif.example',
      'https://www.client-fictif.example:8443',
      'https://www.client-fictif.example.pirate.example',
      'https://pirate.example/https://www.client-fictif.example',
      'http://127.0.0.1:5322',
      'null',
      '',
    ]) {
      expect(matchOrigin(origin, allowed)).toBe(false);
    }
  });

  it('supports host wildcards the way frame-ancestors does, and nothing wider', () => {
    expect(matchOrigin('https://abc-123.filesusr.com', allowed)).toBe(true);
    expect(matchOrigin('https://a.b.filesusr.com', allowed)).toBe(true);
    for (const origin of [
      'https://filesusr.com',
      'https://pirate-filesusr.com',
      'https://abc.filesusr.com.pirate.example',
      'http://abc.filesusr.com',
      'https://abc.filesusr.com:8443',
      'https://pirate.example/.filesusr.com',
    ]) {
      expect(matchOrigin(origin, allowed)).toBe(false);
    }
    expect(matchOrigin('https://pirate.example', ['*'])).toBe(false);
    expect(matchOrigin('https://pirate.example', ['https://*'])).toBe(false);
    // A wildcard on a public suffix (or on any host that does not need one) would let every site in.
    for (const [origin, wildcard] of [
      ['https://pirate.com', 'https://*.com'],
      ['https://pirate.co.uk', 'https://*.co.uk'],
      ['https://pirate.pages.dev', 'https://*.pages.dev'],
      ['https://pirate.wixsite.com', 'https://*.wixsite.com'],
      ['https://blog.client-fictif.example', 'https://*.client-fictif.example'],
    ] as const) {
      expect(matchOrigin(origin, [wildcard]), wildcard).toBe(false);
    }
    expect(matchOrigin('https://pirate.example', ['https://*.'])).toBe(false);
    expect(matchOrigin('https://a.pirate.example', ['https://*.*.example'])).toBe(false);
    expect(matchOrigin('https://pirate.example', [])).toBe(false);
  });

  it('picks the first allowed candidate as parent origin', () => {
    expect(pickParentOrigin([undefined, null, 'https://pirate.example', 'http://127.0.0.1:5321'], allowed)).toBe('http://127.0.0.1:5321');
    expect(pickParentOrigin(['https://pirate.example'], allowed)).toBeNull();
    expect(originOf('https://www.client-fictif.example/page?x=1#y')).toBe('https://www.client-fictif.example');
    expect(originOf('')).toBeNull();
    expect(originOf('about:blank')).toBeNull();
    expect(originOf('pas une url')).toBeNull();
  });
});

describe('embed events', () => {
  it('reads only the two known events', () => {
    expect(readEmbedEvent({ type: 'e3d:step', detail: { step: 'dimensions', index: 2 } })).toEqual({
      type: 'e3d:step',
      detail: { step: 'dimensions', index: 2 },
    });
    expect(readEmbedEvent({ type: 'e3d:lead-sent' })).toEqual({ type: 'e3d:lead-sent', detail: {} });
    for (const data of [null, 'e3d:step', { type: 'e3d:resize', height: 1 }, { type: 'e3d:other' }, { type: 'click' }]) {
      expect(readEmbedEvent(data)).toBeNull();
    }
  });

  it('keeps flat primitive values and short strings only', () => {
    expect(
      sanitizeDetail({
        step: 'dimensions',
        index: 2,
        done: true,
        nested: { a: 1 },
        list: [1, 2],
        nothing: null,
        fn: () => 1,
        big: 'x'.repeat(81),
        nan: Number.NaN,
      }),
    ).toEqual({ step: 'dimensions', index: 2, done: true });
    expect(sanitizeDetail('texte')).toEqual({});
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`k${index}`, index]));
    expect(Object.keys(sanitizeDetail(many))).toHaveLength(12);
  });

  it('drops anything that looks like an email address or a phone number on the child side', () => {
    expect(
      scrubDetail({
        step: 'contact',
        trade: 'pergola',
        index: 4,
        email: 'camille@prospect.example',
        phone: '06 39 98 01 23',
        intl: '+33639980123',
        postcode: '69003',
      }),
    ).toEqual({ step: 'contact', trade: 'pergola', index: 4, postcode: '69003' });
  });
});
