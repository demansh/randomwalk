import { describe, expect, it, vi } from 'vitest';
import {
  buildDetails,
  chunk,
  cleanExtract,
  creditOf,
  fetchJson,
  fetchWikiBundle,
  MAX_CREDIT_LENGTH,
  parseEntities,
  parseExtracts,
  parseImageInfo,
  parseWikiBundle,
  serializeDetails,
  summarizeDetails,
  wikidataIdOf,
  WikiError,
  type WikiBundle,
} from './wiki';

const entitiesResponse = {
  entities: {
    Q1: {
      id: 'Q1',
      claims: { P18: [{ mainsnak: { datavalue: { value: 'Mother.jpg' } } }] },
      sitelinks: { ruwiki: { title: 'Мать Армения' }, enwiki: { title: 'Mother Armenia' } },
    },
    Q2: { id: 'Q2', claims: {}, sitelinks: { ruwiki: { title: 'Наири' } } },
    Q3: { id: 'Q3', missing: '' },
    Q4: { id: 'Q5', redirects: { from: 'Q4', to: 'Q5' }, claims: {}, sitelinks: {} },
  },
};

const ruExtracts = {
  query: {
    normalized: [{ from: 'наири', to: 'Наири' }],
    redirects: [{ from: 'Наири', to: 'Наири (кинотеатр)' }],
    pages: [
      { title: 'Мать Армения', extract: 'Монуме́нт\nв Ереване.' },
      { title: 'Наири (кинотеатр)', extract: 'Кинотеатр.' },
      { title: 'Пусто', extract: '   ' },
      { title: 'Нет', missing: true },
    ],
  },
};

const enExtracts = {
  query: { pages: [{ title: 'Mother Armenia', extract: 'A statue.' }] },
};

const imageInfoResponse = {
  query: {
    normalized: [{ from: 'File:mother.jpg', to: 'File:Mother.jpg' }],
    pages: [
      {
        title: 'File:Mother.jpg',
        imageinfo: [
          {
            extmetadata: {
              Artist: { value: '<a href="//x">Jane &amp; John</a>' },
              LicenseShortName: { value: 'CC BY-SA 4.0' },
            },
          },
        ],
      },
      { title: 'File:Bare.jpg', imageinfo: [{ extmetadata: {} }] },
      { title: 'File:Broken.jpg' },
    ],
  },
};

const bundle: WikiBundle = {
  entities: [entitiesResponse],
  extracts: { ru: [ruExtracts], en: [enExtracts] },
  imageInfo: [imageInfoResponse],
};

describe('wikidataIdOf', () => {
  it.each([
    [{ wikidata: 'Q42' }, 'Q42'],
    [{ wikidata: ' Q42 ; Q7' }, 'Q42'],
    [{ wikidata: 'q42' }, null],
    [{ wikidata: 'Q0' }, null],
    [{ wikidata: 'https://www.wikidata.org/wiki/Q42' }, null],
    [{}, null],
  ])('reads %o as %s', (tags, expected) => {
    expect(wikidataIdOf(tags)).toBe(expected);
  });
});

describe('parseEntities', () => {
  it('extracts image and article titles, skipping missing entities', () => {
    const entities = parseEntities([entitiesResponse, { error: { code: 'x' } }]);

    expect(entities.get('Q1')).toEqual({
      image: 'Mother.jpg',
      titles: { ru: 'Мать Армения', en: 'Mother Armenia' },
    });
    expect(entities.get('Q2')).toEqual({ image: null, titles: { ru: 'Наири' } });
    expect(entities.has('Q3')).toBe(false);
  });

  it('finds redirected entities by their old id', () => {
    const entities = parseEntities([entitiesResponse]);

    expect(entities.get('Q4')).toEqual({ image: null, titles: {} });
    expect(entities.get('Q5')).toBe(entities.get('Q4'));
  });
});

describe('parseExtracts', () => {
  it('follows normalization and redirects and cleans the text', () => {
    // GIVEN extracts with a normalized and redirected title
    const lookup = parseExtracts([ruExtracts]);

    // WHEN looking titles up
    // THEN stress marks and line breaks are gone, blanks and missing pages give null
    expect(lookup('Мать Армения')).toBe('Монумент в Ереване.');
    expect(lookup('наири')).toBe('Кинотеатр.');
    expect(lookup('Пусто')).toBeNull();
    expect(lookup('Нет')).toBeNull();
    expect(lookup('Unknown')).toBeNull();
  });

  it('ignores malformed responses', () => {
    expect(parseExtracts([null, { query: 'x' }, { query: { pages: [1, { x: 1 }] } }])('a')).toBe(
      null,
    );
  });
});

describe('cleanExtract', () => {
  it('removes combining acute accents and collapses whitespace', () => {
    expect(cleanExtract('  Ерева́н —\n\nстолица  ')).toBe('Ереван — столица');
  });
});

describe('parseImageInfo', () => {
  it('builds a plain-text credit from artist and license', () => {
    const credits = parseImageInfo([imageInfoResponse]);

    expect(credits('File:mother.jpg')).toBe('Jane & John, CC BY-SA 4.0');
    expect(credits('File:Bare.jpg')).toBeNull();
    expect(credits('File:Broken.jpg')).toBeNull();
  });
});

describe('creditOf', () => {
  it('truncates long artist names', () => {
    const credit = creditOf('a'.repeat(300), 'CC0');

    expect(credit).toBe(`${'a'.repeat(MAX_CREDIT_LENGTH - 1)}…, CC0`);
  });

  it('uses whatever part is present', () => {
    expect(creditOf(null, 'CC0')).toBe('CC0');
    expect(creditOf('Jane', null)).toBe('Jane');
    expect(creditOf(null, null)).toBeNull();
  });
});

describe('buildDetails', () => {
  it('joins places with photos and articles, sorted by osm id', () => {
    // GIVEN places linked to Wikidata, one without a link and one with an unknown entity
    const pois = [
      { osmId: 'w5' as const, tags: { wikidata: 'Q2' } },
      { osmId: 'n9' as const, tags: { wikidata: 'Q1' } },
      { osmId: 'n1' as const, tags: {} },
      { osmId: 'n2' as const, tags: { wikidata: 'Q3' } },
      { osmId: 'n3' as const, tags: { wikidata: 'Q4' } },
    ];

    // WHEN building details
    const details = buildDetails(pois, bundle);

    // THEN only places with something to show remain, in dataset order
    expect(Object.keys(details.items)).toEqual(['n9', 'w5']);
    expect(details).toEqual({
      version: 1,
      items: {
        n9: {
          image: { file: 'Mother.jpg', credit: 'Jane & John, CC BY-SA 4.0' },
          ru: { title: 'Мать Армения', extract: 'Монумент в Ереване.' },
          en: { title: 'Mother Armenia', extract: 'A statue.' },
        },
        w5: { ru: { title: 'Наири', extract: 'Кинотеатр.' } },
      },
    });
  });
});

describe('serializeDetails', () => {
  it('writes one place per line and round-trips', () => {
    const details = buildDetails([{ osmId: 'n9', tags: { wikidata: 'Q1' } }], bundle);
    const json = serializeDetails(details);

    expect(json.split('\n')).toEqual([
      '{',
      '  "version": 1,',
      '  "items": {',
      expect.stringMatching(/^ {4}"n9": {/),
      '  }',
      '}',
      '',
    ]);
    expect(JSON.parse(json)).toEqual(details);
  });

  it('writes an empty object without items', () => {
    expect(JSON.parse(serializeDetails({ version: 1, items: {} }))).toEqual({
      version: 1,
      items: {},
    });
  });
});

describe('summarizeDetails', () => {
  it('counts photos and articles', () => {
    const details = buildDetails(
      [
        { osmId: 'n9', tags: { wikidata: 'Q1' } },
        { osmId: 'w5', tags: { wikidata: 'Q2' } },
      ],
      bundle,
    );

    expect(summarizeDetails(details, 2048)).toBe(
      'details: 2 places (photo=1 ru=2 en=1), 2.0 KB gzip',
    );
  });
});

describe('chunk', () => {
  it('splits into batches of the given size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe('fetchJson', () => {
  it('sends a GET with the user agent and json format', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({ ok: true })));

    await expect(fetchJson('https://api.test/w', { a: 'b' }, { fetchFn })).resolves.toEqual({
      ok: true,
    });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/w?format=json&a=b');
    expect(init.headers).toEqual({ 'User-Agent': 'randomwalk-poi-builder' });
  });

  it('retries 429 honoring Retry-After, then succeeds', async () => {
    // GIVEN a rate-limited first response
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429, { 'Retry-After': '7' }))
      .mockResolvedValueOnce(jsonResponse({ ok: 1 }));
    const sleep = vi.fn(() => Promise.resolve());

    // WHEN fetching
    const result = await fetchJson('https://api.test/w', {}, { fetchFn, sleep });

    // THEN it waits as asked and returns the second response
    expect(result).toEqual({ ok: 1 });
    expect(sleep).toHaveBeenCalledWith(7000);
  });

  it('gives up after the last attempt', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({}, 503)));
    const sleep = vi.fn(() => Promise.resolve());

    await expect(
      fetchJson('https://api.test/w', {}, { fetchFn, sleep, maxAttempts: 2, baseDelayMs: 1 }),
    ).rejects.toThrow(/responded 503 after 2 attempt/);
    expect(sleep).toHaveBeenCalledWith(1);
  });

  it('does not retry client errors', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(jsonResponse({}, 400)));

    await expect(fetchJson('https://api.test/w', {}, { fetchFn })).rejects.toBeInstanceOf(
      WikiError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('wraps network failures', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new Error('offline')));

    await expect(fetchJson('https://api.test/w', {}, { fetchFn })).rejects.toThrow(/offline/);
  });
});

describe('fetchWikiBundle', () => {
  it('drops unknown entities, then fetches extracts and image info with pauses', async () => {
    // GIVEN Wikidata that rejects one id first
    const requested: URL[] = [];
    const fetchFn = vi.fn((input: string | URL | Request) => {
      const url = new URL(input instanceof Request ? input.url : input);
      requested.push(url);
      if (url.hostname === 'www.wikidata.org') {
        const ids = url.searchParams.get('ids') ?? '';
        return Promise.resolve(
          jsonResponse(
            ids.includes('Q3')
              ? { error: { code: 'no-such-entity', id: 'Q3' } }
              : { entities: { Q1: entitiesResponse.entities.Q1 } },
          ),
        );
      }
      return Promise.resolve(jsonResponse({ query: { pages: [] } }));
    });
    const sleep = vi.fn(() => Promise.resolve());
    const log = vi.fn();

    // WHEN fetching the bundle
    const result = await fetchWikiBundle(
      [
        { osmId: 'n1', tags: { wikidata: 'Q3' } },
        { osmId: 'n2', tags: { wikidata: 'Q1' } },
        { osmId: 'n3', tags: { wikidata: 'Q1' } },
      ],
      { fetchFn, sleep, log, pauseMs: 5 },
    );

    // THEN the bad id is skipped and every follow-up request is made once, politely
    expect(requested.map((url) => url.hostname)).toEqual([
      'www.wikidata.org',
      'www.wikidata.org',
      'ru.wikipedia.org',
      'en.wikipedia.org',
      'commons.wikimedia.org',
    ]);
    expect(requested[1]?.searchParams.get('ids')).toBe('Q1');
    expect(requested[2]?.searchParams.get('titles')).toBe('Мать Армения');
    expect(requested[4]?.searchParams.get('titles')).toBe('File:Mother.jpg');
    expect(log).toHaveBeenCalledWith('Wikidata has no entity Q3, skipping it');
    expect(sleep).toHaveBeenCalledTimes(4);
    expect(result.entities).toHaveLength(1);
    expect(result.extracts.ru).toHaveLength(1);
    expect(result.imageInfo).toHaveLength(1);
  });

  it('makes no requests without Wikidata links', async () => {
    const fetchFn = vi.fn();

    await expect(fetchWikiBundle([{ osmId: 'n1', tags: {} }], { fetchFn })).resolves.toEqual({
      entities: [],
      extracts: { ru: [], en: [] },
      imageInfo: [],
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('parseWikiBundle', () => {
  it('round-trips a cached bundle', () => {
    expect(parseWikiBundle(JSON.stringify(bundle))).toEqual(bundle);
  });

  it('rejects malformed caches', () => {
    expect(() => parseWikiBundle('[]')).toThrow(WikiError);
  });
});
