import assert from 'node:assert/strict';
import test from 'node:test';
import { checkProjectUrl } from '../worker/checker.ts';

test('checkProjectUrl returns alive for 200 HEAD response', async () => {
  const mockFetch = (async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
  const result = await checkProjectUrl('https://bettergov.ph', 5000, mockFetch);

  assert.equal(result.isAlive, true);
  assert.equal(result.statusCode, 200);
  assert.equal(result.errorMessage, null);
  assert.ok(result.latencyMs >= 0);
});

test('checkProjectUrl falls back to GET when HEAD returns 405', async () => {
  const methods: string[] = [];
  const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    methods.push(init?.method ?? 'GET');
    if (init?.method === 'HEAD') {
      return new Response(null, { status: 405 });
    }
    return new Response('ok', { status: 200 });
  }) as unknown as typeof fetch;

  const result = await checkProjectUrl('https://audits.bettergov.ph', 5000, mockFetch);
  assert.deepEqual(methods, ['HEAD', 'GET']);
  assert.equal(result.isAlive, true);
  assert.equal(result.statusCode, 200);
});

test('checkProjectUrl marks 503 as dead', async () => {
  const mockFetch = (async () =>
    new Response(null, { status: 503, statusText: 'Service Unavailable' })) as unknown as typeof fetch;

  const result = await checkProjectUrl('https://placecheck.bettergov.ph', 5000, mockFetch);
  assert.equal(result.isAlive, false);
  assert.equal(result.statusCode, 503);
  assert.match(result.errorMessage ?? '', /503/);
});

test('checkProjectUrl handles network errors gracefully', async () => {
  const mockFetch = (async () => {
    throw new Error('DNS resolution failed');
  }) as unknown as typeof fetch;

  const result = await checkProjectUrl('https://broken.bettergov.ph', 5000, mockFetch);
  assert.equal(result.isAlive, false);
  assert.equal(result.statusCode, null);
  assert.equal(result.errorMessage, 'DNS resolution failed');
});

test('checkProjectUrl detects Vercel and Cloudflare bot protection headers', async () => {
  const vercelFetch = (async () =>
    new Response(null, {
      status: 429,
      headers: { 'x-vercel-mitigated': 'challenge' },
    })) as unknown as typeof fetch;

  const vercelResult = await checkProjectUrl('https://bettertaalbatangas.org', 5000, vercelFetch);
  assert.equal(vercelResult.isAlive, false);
  assert.equal(vercelResult.statusCode, 429);
  assert.equal(vercelResult.errorMessage, 'Bot Protection (HTTP 429)');

  const cfFetch = (async () =>
    new Response(null, {
      status: 403,
      headers: { 'cf-mitigated': 'challenge' },
    })) as unknown as typeof fetch;

  const cfResult = await checkProjectUrl('https://example.bettergov.ph', 5000, cfFetch);
  assert.equal(cfResult.isAlive, false);
  assert.equal(cfResult.statusCode, 403);
  assert.equal(cfResult.errorMessage, 'Bot Protection (HTTP 403)');
});
