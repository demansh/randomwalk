import { describe, expect, it, vi } from 'vitest';
import {
  fetchRaw,
  OVERPASS_QUERY,
  OverpassError,
  parseOverpassResponse,
  USER_AGENT,
} from './overpass';
import { loadSample } from './fixtures';

const URL = 'https://overpass.example/api/interpreter';

const respond = (status: number, body = ''): Response => new Response(body, { status });

function fetchSequence(...responses: Response[]) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const response of responses) {
    fetchFn.mockResolvedValueOnce(response);
  }
  return fetchFn;
}

describe('OVERPASS_QUERY', () => {
  it('targets the Yerevan admin_level 4 boundary and returns geometry', () => {
    expect(OVERPASS_QUERY).toContain('["admin_level"="4"]["name:en"="Yerevan"]');
    expect(OVERPASS_QUERY).toContain('[out:json][timeout:180]');
    expect(OVERPASS_QUERY).toContain('out tags geom;');
  });
});

describe('fetchRaw', () => {
  it('posts the query with a non-personal User-Agent', async () => {
    // GIVEN a server that answers immediately
    const fetchFn = fetchSequence(respond(200, '{"elements":[]}'));

    // WHEN fetching
    const raw = await fetchRaw({ url: URL, fetchFn });

    // THEN the body and headers are as expected
    expect(raw).toBe('{"elements":[]}');
    const [calledUrl, init] = fetchFn.mock.calls[0] ?? [];
    expect(calledUrl).toBe(URL);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('User-Agent')).toBe(USER_AGENT);
    expect(new URLSearchParams(init?.body as string).get('data')).toBe(OVERPASS_QUERY);
  });

  it.each([429, 502, 503, 504])('retries with backoff after %d', async (status) => {
    // GIVEN a server that is busy twice and then answers
    const fetchFn = fetchSequence(respond(status), respond(status), respond(200, 'ok'));
    const sleep = vi.fn(() => Promise.resolve());

    // WHEN fetching
    const raw = await fetchRaw({ url: URL, fetchFn, sleep, baseDelayMs: 100 });

    // THEN it succeeds on the third attempt with growing delays
    expect(raw).toBe('ok');
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[100], [300]]);
  });

  it('gives up after the maximum number of attempts', async () => {
    const fetchFn = fetchSequence(respond(429), respond(429), respond(429, 'busy'));

    await expect(fetchRaw({ url: URL, fetchFn, sleep: () => Promise.resolve() })).rejects.toThrow(
      /429 after 3 attempt\(s\): busy/,
    );
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('wraps network failures with the endpoint and the underlying cause', async () => {
    // GIVEN fetch failing before any response, as undici does on ECONNREFUSED
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockRejectedValue(
        new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') }),
      );

    // WHEN fetching
    // THEN the error names the endpoint and the real reason
    await expect(fetchRaw({ url: URL, fetchFn })).rejects.toThrow(
      `Overpass request to ${URL} failed: Error: connect ECONNREFUSED`,
    );
  });

  it('does not retry non-retryable statuses', async () => {
    const fetchFn = fetchSequence(respond(400, 'bad query'));

    await expect(fetchRaw({ url: URL, fetchFn })).rejects.toThrow(OverpassError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('parseOverpassResponse', () => {
  it('parses nodes, ways and relations from the fixture', () => {
    // GIVEN the saved sample response
    // WHEN parsing it
    const response = loadSample();

    // THEN all elements and the data timestamp are read
    expect(response.dataTimestamp).toBe('2026-12-13T19:11:49Z');
    expect(response.elements).toHaveLength(17);
    const relation = response.elements.find((element) => element.type === 'relation');
    expect(relation?.type === 'relation' && relation.members.map((member) => member.role)).toEqual([
      'outer',
      'inner',
    ]);
  });

  it('skips malformed elements and invalid points', () => {
    const raw = JSON.stringify({
      osm3s: { timestamp_osm_base: '2026-12-13T00:00:00Z' },
      elements: [
        { type: 'node', id: 1, lat: 'x', lon: 1 },
        { type: 'area', id: 2 },
        null,
        { type: 'way', id: 3, geometry: [{ lat: 1, lon: 2 }, null], tags: { name: 'W', bad: 1 } },
        { type: 'relation', id: 4, members: [{ type: 'way', geometry: [] }, { type: 'x' }, 5] },
        { type: 'relation', id: 5 },
      ],
    });

    const { elements } = parseOverpassResponse(raw);

    expect(elements).toEqual([
      { type: 'way', id: 3, geometry: [{ lat: 1, lon: 2 }], tags: { name: 'W' } },
      { type: 'relation', id: 4, members: [{ type: 'way', role: '', points: [] }], tags: {} },
      { type: 'relation', id: 5, members: [], tags: {} },
    ]);
  });

  it.each([
    ['invalid JSON', '{', /not valid JSON/],
    ['a non-object', '[]', /not a JSON object/],
    [
      'a runtime error remark',
      JSON.stringify({ remark: 'runtime error: Query timed out', elements: [] }),
      /reported an error/,
    ],
    ['a missing timestamp', JSON.stringify({ elements: [] }), /timestamp_osm_base/],
    [
      'missing elements',
      JSON.stringify({ osm3s: { timestamp_osm_base: '2026-12-13T00:00:00Z' } }),
      /no elements array/,
    ],
  ])('rejects %s', (_case, raw, message) => {
    expect(() => parseOverpassResponse(raw)).toThrow(message);
  });
});
