import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, fetchNovel, parseRetryAfter } from '../src/lib/api.ts';
import { FIRST_BOOK_WAIT_MS, REFILL_ATTEMPTS, fillQueue, retryDelay } from '../src/lib/queue.ts';

const book = (id) => ({ id: String(id), name: '作品', author: '作者', content: '冒頭', url: `https://www.aozora.gr.jp/cards/1/files/${id}.html` });
const unavailable = () => new ApiError(503, 5000);

function harness({ batch, one }) {
  const queue = [];
  let clock = 0;
  const waits = [];
  const calls = { batch: 0, one: 0 };
  return {
    queue, waits, calls,
    options: {
      minimumSize: 2, batchSize: 4,
      size: () => queue.length,
      append: (books) => queue.push(...books),
      fetchBatch: async () => batch(calls.batch++),
      fetchOne: async () => one(calls.one++),
      wait: async (ms) => { waits.push(ms); clock += ms; },
      now: () => clock,
    },
  };
}

test('Retry-After is read in seconds or as a date, and capped', () => {
  assert.equal(parseRetryAfter('5'), 5000);
  assert.equal(parseRetryAfter('9999'), 30000);
  assert.equal(parseRetryAfter(new Date(10_000).toUTCString(), 0), 10000);
  assert.equal(parseRetryAfter('soon'), null);
  assert.equal(parseRetryAfter(null), null);
});

test('a 503 carries the Retry-After hint', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => new Response('{}', { status: 503, headers: { 'retry-after': '5' } });
  await assert.rejects(fetchNovel(new AbortController().signal), (error) => error instanceof ApiError && error.retryAfterMs === 5000);
});

test('retry delay honors Retry-After only while nothing is on screen', () => {
  assert.equal(retryDelay(0, unavailable(), true), 5000);
  assert.equal(retryDelay(0, new Error('network'), true), 1000);
  assert.equal(retryDelay(3, null, true), 8000);
  assert.equal(retryDelay(0, new ApiError(503, 30000), true), 10000);
  assert.equal(retryDelay(0, unavailable(), false), 300);
});

test('the first work survives a cold start: three 503s, then an answer', async () => {
  const h = harness({
    batch: (n) => { if (n < 3) throw unavailable(); return [book(1), book(2)]; },
    one: () => { throw unavailable(); },
  });
  const result = await fillQueue(h.options);
  assert.equal(h.queue.length, 2);
  assert.equal(result.sawRequestFailure, true);
  assert.deepEqual(h.waits, [5000, 5000, 5000]);
});

test('a lasting outage gives up within the first-work budget', async () => {
  const h = harness({ batch: () => { throw unavailable(); }, one: () => { throw unavailable(); } });
  const result = await fillQueue(h.options);
  assert.equal(h.queue.length, 0);
  assert.equal(result.sawRequestFailure, true);
  assert.ok(h.waits.reduce((a, b) => a + b, 0) <= FIRST_BOOK_WAIT_MS);
  // Each try is one batch call and one single call: no burst against a failing API.
  assert.ok(h.calls.batch <= 6);
});

test('once a work is on screen, refills give up after a few quick tries', async () => {
  const h = harness({ batch: () => { throw unavailable(); }, one: () => { throw unavailable(); } });
  h.queue.push(book(1));
  await fillQueue(h.options);
  assert.equal(h.calls.batch, REFILL_ATTEMPTS);
  assert.deepEqual(h.waits, [300, 600]);
});

test('cancellation stops the loop', async () => {
  const h = harness({ batch: () => { throw unavailable(); }, one: () => { throw new DOMException('Aborted', 'AbortError'); } });
  await assert.rejects(fillQueue(h.options), { name: 'AbortError' });
});
