import { strict as assert } from 'node:assert';
import { beforeEach, test } from 'node:test';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../api/index.js';
import type { UserProfile } from '../src/types/index.js';

const profile: UserProfile = {
  handle: 'hyperflow',
  tier: 16,
  rating: 1637,
  class: 4,
  solvedCount: 473,
  bio: 'A & B <3',
  badge: { imageUrl: 'https://cdn.solved.ac/badge.png' },
};

beforeEach(() => {
  process.env.SOLVEDAC_CLIENT_ID = 'test-client';
  process.env.SOLVEDAC_CLIENT_SECRET = 'test-secret';
});

const render = async (handle?: string | string[]) => {
  const headers = new Headers();
  let status = 200;
  let body = '';
  const response = {
    setHeader: headers.set.bind(headers),
    status(code: number) {
      status = code;
      return this;
    },
    send(value: string) {
      body = value;
      return this;
    },
  };
  await handler(
    { query: handle === undefined ? {} : { handle } } as VercelRequest,
    response as VercelResponse
  );
  return { headers, status, body };
};

test('renders the v4 profile, exact rating rank and badge', async t => {
  const requests: Request[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const request = new Request(url, init);
    requests.push(request);
    switch (new URL(request.url).pathname) {
      case '/api/v4/users/hyperflow':
        return Response.json(profile);
      case '/api/v4/rankings/users/search':
        return Response.json({
          exact: { handle: 'hyperflow', rank: 123, globalRank: null },
          items: [{ handle: 'hyperflow2', rank: 1 }],
        });
      case '/badge.png':
        return new Response(new Uint8Array([0, 128, 255]), {
          headers: { 'Content-Type': 'image/png' },
        });
      default:
        throw new Error('Unexpected URL');
    }
  });

  const { status, headers, body } = await render('hyperflow');
  assert.equal(status, 200);
  assert.equal(headers.get('content-type'), 'image/svg+xml');
  assert.match(body, /class="header">hyperflow</);
  assert.match(body, /A &amp; B &lt;3/);
  assert.match(body, /class="rating platinum">1637</);
  assert.match(body, /class="rank platinum">Platinum V</);
  assert.match(body, /class="item-number">123</);
  assert.match(body, /class="item-number">473</);
  assert.match(body, /href="data:image\/png;base64,AID\//);
  assert.doesNotMatch(body, /test-secret|undefined/);

  assert.equal(requests.length, 3);
  const [user, ranking, badge] = requests;
  assert.equal(user.url, 'https://solved.ac/api/v4/users/hyperflow');
  const query = new URL(ranking.url).searchParams;
  assert.equal(query.get('q'), 'hyperflow');
  assert.equal(query.get('sort'), 'rating');
  for (const request of [user, ranking]) {
    assert.equal(new URL(request.url).origin, 'https://solved.ac');
    assert.equal(request.headers.get('x-client-id'), 'test-client');
    assert.equal(request.headers.get('x-client-secret'), 'test-secret');
    assert.equal(request.redirect, 'error');
  }
  assert.equal(badge.url, profile.badge?.imageUrl);
  assert.equal(badge.headers.has('x-client-id'), false);
  assert.equal(badge.headers.has('x-client-secret'), false);
});

test('handles nullable fields and never uses another user’s prefix match', async t => {
  const handle = 'a&b+#';
  const calls: URL[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(new URL(url));
    return calls.length === 1
      ? Response.json({
          ...profile,
          handle,
          tier: null,
          bio: null,
          badge: null,
        })
      : Response.json({ exact: null, items: [{ handle: 'a&b+#2', rank: 1 }] });
  });
  const { status, body } = await render(handle);
  assert.equal(status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].pathname, '/api/v4/users/a%26b%2B%23');
  assert.equal(calls[1].searchParams.get('q'), handle);
  assert.match(body, /class="header">a&amp;b\+#</);
  assert.match(body, /class="rank unrated">Unrated</);
  assert.match(body, /class="item-number">-</);
  assert.doesNotMatch(body, /<image |undefined|null/);
});

test('still renders a profile when the ranking and badge are unavailable', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Request failed');
  });
  fetch.mock.mockImplementationOnce(async () => Response.json(profile));
  const { status, body } = await render(profile.handle);
  assert.equal(status, 200);
  assert.match(body, /class="item-number">-</);
  assert.doesNotMatch(body, /<image |undefined|null/);
});

test('rejects malformed handles before making API calls', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.error()
  );
  for (const handle of [
    undefined,
    '',
    '  ',
    '.',
    '..',
    ['one', 'two'],
    'a'.repeat(65),
  ]) {
    assert.equal((await render(handle)).status, 400);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('requires both credentials before making API calls', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.error()
  );
  delete process.env.SOLVEDAC_CLIENT_SECRET;
  const { status, body } = await render(profile.handle);
  assert.equal(status, 500);
  assert.doesNotMatch(body, /test-client/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('distinguishes missing profiles, rate limits and upstream errors', async t => {
  for (const [upstream, expected] of [
    [404, 404],
    [429, 429],
    [401, 502],
    [500, 502],
  ]) {
    const fetch = t.mock.method(
      globalThis,
      'fetch',
      async () =>
        new Response('test-secret', {
          status: upstream,
          headers: { 'Retry-After': '12' },
        })
    );
    const { status, headers, body } = await render(profile.handle);
    assert.equal(status, expected);
    assert.equal(headers.get('retry-after'), upstream === 429 ? '12' : null);
    assert.doesNotMatch(body, /test-secret/);
    assert.equal(fetch.mock.callCount(), 1);
    fetch.mock.restore();
  }
});

test('rejects incomplete profiles instead of caching a broken SVG', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ handle: profile.handle })
  );
  const { status, body, headers } = await render(profile.handle);
  assert.equal(status, 502);
  assert.doesNotMatch(body, /<svg|undefined/);
  assert.equal(headers.has('cache-control'), false);
  assert.equal(fetch.mock.callCount(), 1);
});

test('does not request badge images outside solved.ac', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ exact: null, items: [] })
  );
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({
      ...profile,
      badge: { imageUrl: 'https://solved.ac.example.com/badge.png' },
    })
  );
  const { status, body } = await render(profile.handle);
  assert.equal(status, 200);
  assert.equal(fetch.mock.callCount(), 2);
  assert.doesNotMatch(body, /<image /);
});
