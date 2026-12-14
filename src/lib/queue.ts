import { ApiError } from './api.ts';
import type { Book } from './books.ts';

/** Keep trying for the first work this long: a cold API instance answers 503 for a few seconds. */
export const FIRST_BOOK_WAIT_MS = 25000;
/** Once a work is on screen, refill quietly and give up quickly. */
export const REFILL_ATTEMPTS = 3;

export interface FillOptions {
  minimumSize: number;
  batchSize: number;
  size: () => number;
  append: (books: Book[]) => void;
  fetchBatch: (count: number) => Promise<Book[]>;
  fetchOne: () => Promise<Book>;
  wait: (ms: number) => Promise<void>;
  now?: () => number;
}

/** Wait before the next try, honoring the server's Retry-After without hammering it. */
export function retryDelay(attempt: number, error: unknown, waitingForFirst: boolean): number {
  if (!waitingForFirst) return 300 * (attempt + 1);
  const backoff = Math.min(1000 * 2 ** attempt, 8000);
  const hinted = error instanceof ApiError && error.retryAfterMs !== null ? error.retryAfterMs : 0;
  return Math.min(Math.max(backoff, hinted), 10000);
}

/**
 * Fill the queue up to `minimumSize`. While nothing is on screen, keep retrying
 * for up to FIRST_BOOK_WAIT_MS; after that, make at most REFILL_ATTEMPTS tries.
 */
export async function fillQueue(options: FillOptions): Promise<{ sawRequestFailure: boolean }> {
  const now = options.now ?? Date.now;
  const deadline = now() + FIRST_BOOK_WAIT_MS;
  let sawRequestFailure = false;
  let refillTries = 0;
  for (let attempt = 0; options.size() < options.minimumSize; attempt++) {
    let lastError: unknown = null;
    try {
      options.append(await options.fetchBatch(options.batchSize));
    } catch {
      // A warm single-item cache can still answer when a batch request hits
      // a cold serverless instance. Try one item before backing off.
      try {
        options.append([await options.fetchOne()]);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        sawRequestFailure = true;
        lastError = error;
      }
    }
    if (options.size() >= options.minimumSize) break;

    const waitingForFirst = options.size() === 0;
    if (!waitingForFirst && ++refillTries >= REFILL_ATTEMPTS) break;
    const delay = retryDelay(waitingForFirst ? attempt : refillTries - 1, lastError, waitingForFirst);
    if (waitingForFirst && now() + delay > deadline) break;
    await options.wait(delay);
  }
  return { sawRequestFailure };
}
