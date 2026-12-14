'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useBooks } from '@/contexts/BookContext';
import { fetchNovel, fetchNovels } from '@/lib/api';
import type { Book } from '@/lib/books';
import { fillQueue } from '@/lib/queue';

const MINIMUM_QUEUE_SIZE = 2;
const REFILL_BATCH_SIZE = 4;
/** Say that the first work is taking longer than usual after this long. */
const SLOW_NOTICE_MS = 6000;

function waitForRetry(signal: AbortSignal, delayMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(finish, delayMs);

    function finish() {
      signal.removeEventListener('abort', abort);
      resolve();
    }

    function abort() {
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      reject(new DOMException('Aborted', 'AbortError'));
    }

    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });
}

export function useNovelQueue() {
  const { queuedBooks, setQueuedBooks, likedBooks, favoriteBooks, isHydrated } = useBooks();
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const known = useRef(new Set<string>());
  const queue = useRef(queuedBooks);
  queue.current = queuedBooks;

  useEffect(() => {
    for (const book of [...queuedBooks, ...likedBooks, ...favoriteBooks]) known.current.add(book.id);
  }, [queuedBooks, likedBooks, favoriteBooks]);

  useEffect(() => () => { pending.current?.abort(); pending.current = null; }, []);

  const refill = useCallback(async () => {
    if (pending.current || !isHydrated) return;
    const controller = new AbortController();
    pending.current = controller;
    setIsFetching(true);
    setError(null);
    const append = (books: Book[]) => {
      if (controller.signal.aborted) return;
      const fresh = books.filter((book) => {
        if (known.current.has(book.id)) return false;
        known.current.add(book.id);
        return true;
      });
      if (fresh.length) {
        queue.current = [...queue.current, ...fresh];
        setQueuedBooks((previous) => [...previous, ...fresh]);
      }
    };
    const slowNotice = queue.current.length === 0
      ? window.setTimeout(() => setIsSlow(true), SLOW_NOTICE_MS) : undefined;
    try {
      const { sawRequestFailure } = await fillQueue({
        minimumSize: MINIMUM_QUEUE_SIZE,
        batchSize: REFILL_BATCH_SIZE,
        size: () => queue.current.length,
        append,
        fetchBatch: (count) => fetchNovels(count, controller.signal),
        fetchOne: () => fetchNovel(controller.signal),
        wait: (ms) => waitForRetry(controller.signal, ms),
      });
      if (queue.current.length === 0 && !controller.signal.aborted) {
        setError(sawRequestFailure
          ? '作品を読み込めませんでした。少し待ってから、もう一度お試しください。'
          : 'まだ読んでいない作品が見つかりませんでした。もう一度探せます。');
      }
    } catch {
      if (!controller.signal.aborted && queue.current.length === 0) {
        setError('作品を読み込めませんでした。少し待ってから、もう一度お試しください。');
      }
    } finally {
      window.clearTimeout(slowNotice);
      setIsSlow(false);
      if (pending.current === controller) {
        pending.current = null;
        setIsFetching(false);
      }
    }
  }, [isHydrated, setQueuedBooks]);

  useEffect(() => {
    if (isHydrated && queuedBooks.length < 2 && !error) void refill();
  }, [isHydrated, queuedBooks.length, error, refill]);

  return { isFetching, isSlow, error, refill };
}
