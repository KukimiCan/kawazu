'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { ArrowLeft, ArrowRight, Bookmark, LoaderCircle, RotateCcw } from 'lucide-react';
import { Passage } from '@/components/Passage';
import { useBooks } from '@/contexts/BookContext';
import { useDisplay } from '@/contexts/DisplayContext';
import { useNovelQueue } from '@/hooks/useNovelQueue';
import { swipeDirection, type Book, type Shelf } from '@/lib/books';

/** motion attaches a ref only on mount, so the passage that moves up from the queue is looked up instead. */
const ACTIVE_SCROLLER = '.reader-scroll[data-active="true"]';
/** Set after the first choice, so the swipe guide belongs to the first visit only. */
const GUIDE_KEY = 'kawazuGuideSeen';
/** "戻る" stays until reading starts, or this long when the work fits the screen. Ctrl+Z and Tab reach it at any time. */
const UNDO_VISIBLE_MS = 6000;

function isInteractiveTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('button, a, input, textarea, select, [contenteditable], dialog'));
}

export default function Home() {
  const { queuedBooks, setQueuedBooks, likedBooks, favoriteBooks, placeOnShelf, isHydrated } = useBooks();
  const { font, textSize } = useDisplay();
  const { isFetching, isSlow, error, refill } = useNovelQueue();
  const [lastChoice, setLastChoice] = useState<{ book: Book; saved: boolean; previousShelf: Shelf | null } | null>(null);
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<'rest' | 'skip' | 'save'>('rest');
  const [intent, setIntent] = useState<'left' | 'right' | null>(null);
  const [undoVisible, setUndoVisible] = useState(false);
  const [guide, setGuide] = useState({ left: false, right: false });
  const [excerptHeight, setExcerptHeight] = useState<number>();
  const activeBook = queuedBooks[0] ?? null;
  const choiceLock = useRef(false);
  const mounted = useRef(true);
  const roomRef = useRef<HTMLDivElement>(null);
  const animations = useRef<ReturnType<typeof animate>[]>([]);
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotation = useMotionValue(0);
  const opacity = useMotionValue(1);
  const erase = useMotionValue(0);
  // Pulling right opens a gap on the left; the bookmark appears inside it.
  const cueOpacity = useTransform(() => Math.min(1, Math.max(0, (x.get() - 8) / 32)) * opacity.get());
  const maskImage = useTransform(erase, (progress) =>
    `linear-gradient(135deg, #000 ${100 - progress * 120}%, transparent ${120 - progress * 120}%)`);

  useLayoutEffect(() => {
    // Reset only after React has replaced the outgoing work, never on its last frame.
    x.set(0);
    y.set(0);
    rotation.set(0);
    opacity.set(1);
    erase.set(0);
    choiceLock.current = false;
    setPhase('rest');
  }, [activeBook?.id, x, y, rotation, opacity, erase]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      animations.current.forEach((animation) => animation.stop());
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    let seen = likedBooks.length + favoriteBooks.length > 0;
    try { seen = seen || localStorage.getItem(GUIDE_KEY) !== null; } catch { /* Show the guide when storage is unavailable. */ }
    if (!seen) setGuide({ left: true, right: true });
    // Decide once, from what was saved before this visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  useEffect(() => {
    if (!lastChoice) return;
    setUndoVisible(true);
    const scroller = roomRef.current?.querySelector<HTMLElement>(ACTIVE_SCROLLER);
    if (!scroller) return;
    const hide = () => setUndoVisible(false);
    if (scroller.scrollHeight <= scroller.clientHeight) {
      const timeout = window.setTimeout(hide, UNDO_VISIBLE_MS);
      return () => window.clearTimeout(timeout);
    }
    scroller.addEventListener('scroll', hide, { once: true, passive: true });
    return () => scroller.removeEventListener('scroll', hide);
  }, [lastChoice, activeBook?.id]);

  useLayoutEffect(() => {
    const room = roomRef.current;
    const scroller = room?.querySelector<HTMLElement>(ACTIVE_SCROLLER);
    if (!room || !scroller) return;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const text = scroller.querySelector<HTMLElement>('.reading-text');
      const end = scroller.querySelector<HTMLElement>('.excerpt-end');
      if (!text || !end) return;
      const available = room.clientHeight;
      let height = available;
      if (end.offsetTop + end.offsetHeight > available) {
        const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
        // Keep half a line visible at the lower edge at every font and viewport size.
        for (const paragraph of text.querySelectorAll<HTMLElement>('.passage-paragraph')) {
          const lines = Math.min(Math.round(paragraph.offsetHeight / lineHeight), Math.floor((available - paragraph.offsetTop) / lineHeight + 0.5));
          if (lines < 1) break;
          height = paragraph.offsetTop + (lines - 0.5) * lineHeight;
        }
      }
      setExcerptHeight(height);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    measure();
    void document.fonts.ready.then(measure);
    return () => { cancelled = true; observer.disconnect(); };
  }, [activeBook?.id, font, textSize]);

  const commitChoice = useCallback((book: Book, save: boolean) => {
    const previousShelf = favoriteBooks.some((item) => item.id === book.id) ? 'favorites'
      : likedBooks.some((item) => item.id === book.id) ? 'liked' : null;
    if (save && !previousShelf) placeOnShelf(book, 'liked');
    setLastChoice({ book, saved: save, previousShelf });
    setQueuedBooks((previous) => previous.filter((item) => item.id !== book.id));
    setMessage(save ? '栞をはさみました' : '次の一篇へ');
    setGuide((previous) => save ? { ...previous, right: false } : { ...previous, left: false });
    try { localStorage.setItem(GUIDE_KEY, '1'); } catch { /* The guide simply appears again next time. */ }
  }, [favoriteBooks, likedBooks, placeOnShelf, setQueuedBooks]);

  const choose = useCallback(async (save: boolean, releaseVelocity = 0) => {
    if (!activeBook || choiceLock.current) return;
    choiceLock.current = true;
    setPhase(save ? 'save' : 'skip');
    setIntent(null);
    animations.current.forEach((animation) => animation.stop());
    if (reducedMotion) {
      // Nothing to animate. A zero-length fade would finish after the reset and leave the next work invisible.
      commitChoice(activeBook, save);
      return;
    }
    const duration = save ? 1 : 0.9;
    const destination = save ? Math.max(100, x.get() + 64) : Math.min(-36, x.get() - 28);
    const travel = Math.max(1, Math.abs(destination - x.get()));
    // Match the drag's release speed without a spring rebound or a stop at release.
    const departureEase: [number, number, number, number] = releaseVelocity
      ? [0.24, Math.min(0.85, Math.abs(releaseVelocity) * 0.2 * duration * 0.24 / travel), 0.4, 1]
      : [0.32, 0, 0.45, 1];
    animations.current = [
      animate(x, destination, { duration, ease: departureEase }),
      animate(y, save ? -12 : 0, { duration, ease: [0.32, 0, 0.45, 1] }),
      animate(rotation, save ? 0.8 : 0, { duration, ease: [0.32, 0, 0.45, 1] }),
      animate(opacity, [1, 1, 0], { duration, times: [0, 0.25, 1], ease: 'easeInOut' }),
      animate(erase, save ? 0 : 1, { duration, ease: [0.4, 0, 0.4, 1] }),
    ];
    await Promise.all(animations.current);
    if (!mounted.current) return;
    commitChoice(activeBook, save);
  }, [activeBook, commitChoice, erase, opacity, reducedMotion, rotation, x, y]);

  const undo = useCallback(() => {
    if (!lastChoice || choiceLock.current) return;
    animations.current.forEach((animation) => animation.stop());
    if (lastChoice.saved) placeOnShelf(lastChoice.book, lastChoice.previousShelf);
    setQueuedBooks((previous) => [lastChoice.book, ...previous.filter((book) => book.id !== lastChoice.book.id)]);
    setLastChoice(null);
    setMessage('ひとつ前の作品に戻りました');
    x.set(0);
    opacity.set(1);
    setIntent(null);
  }, [lastChoice, opacity, placeOnShelf, setQueuedBooks, x]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.shiftKey || document.querySelector('dialog[open]')) return;
      if ((event.ctrlKey || event.metaKey) && !event.repeat && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
        return;
      }
      if (event.ctrlKey || event.metaKey || isInteractiveTarget(event.target)) return;
      const scroller = roomRef.current?.querySelector<HTMLElement>(ACTIVE_SCROLLER);
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && scroller && event.target !== scroller) {
        event.preventDefault();
        scroller.scrollBy({ top: (event.key === 'ArrowDown' ? 1 : -1) * scroller.clientHeight * 0.25, behavior: reducedMotion ? 'instant' : 'smooth' });
        return;
      }
      if (event.repeat) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        void choose(event.key === 'ArrowRight');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, reducedMotion, undo]);

  const onPan = (event: PointerEvent, info: PanInfo) => {
    if (!activeBook || choiceLock.current || isInteractiveTarget(event.target) || Math.abs(info.offset.y) > Math.abs(info.offset.x)) return;
    animations.current.forEach((animation) => animation.stop());
    x.set(reducedMotion ? 0 : Math.max(-48, Math.min(48, info.offset.x * 0.2)));
    setIntent(swipeDirection(info.offset.x, info.offset.y));
  };
  const onPanEnd = (event: PointerEvent, info: PanInfo) => {
    if (choiceLock.current || isInteractiveTarget(event.target)) return;
    const direction = swipeDirection(info.offset.x, info.offset.y);
    if (direction) void choose(direction === 'right', info.velocity.x);
    else {
      setIntent(null);
      animations.current = [animate(x, 0, { duration: reducedMotion ? 0 : 0.3, ease: 'easeOut' })];
    }
  };

  return <motion.div className="encounter" onPan={onPan} onPanEnd={onPanEnd}>
    <h1 className="sr-only">出会う</h1>
    <section className="reader-stage" data-phase={phase} aria-label="作品の冒頭"
      aria-busy={!activeBook && (isFetching || !isHydrated)}>
      <div className="reader-room" ref={roomRef}>
        {activeBook ? queuedBooks.slice(0, 2).map((book, index) => <motion.div key={book.id}
          className="reader-scroll" tabIndex={index === 0 ? 0 : -1}
          data-active={index === 0} aria-hidden={index !== 0} inert={index !== 0}
          role="region" aria-label="冒頭文。上下にスクロールできます"
          style={index === 0 ? { x, y, rotate: rotation, opacity, maskImage, height: excerptHeight } : { opacity: 0, height: excerptHeight }}>
          <Passage book={book} writing />
          <span className="excerpt-end" aria-hidden="true">＊</span>
        </motion.div>) : error ? <div className="reader-state" role="alert">
          <h2>少し、ひと呼吸。</h2><p>{error}</p>
          <button type="button" className="secondary-button" onClick={() => void refill()} disabled={isFetching}>
            {isFetching ? <LoaderCircle className="spinner" size={17} /> : <RotateCcw size={17} />}
            {isFetching ? '探しています' : 'もう一度探す'}
          </button>
        </div> : <div className="reader-state" role="status"><span className="loading-mark" aria-hidden="true" /><span className="sr-only">一篇を探しています</span>
          {isSlow && <p className="loading-note">書庫を開けるのに、少し時間がかかっています。<br />このままお待ちください。</p>}</div>}
      </div>
    </section>
    <motion.span className="bookmark-cue" aria-hidden="true" data-ready={intent === 'right' || phase === 'save'} style={{ opacity: cueOpacity }}>
      <Bookmark size={26} strokeWidth={1.25} />
    </motion.span>
    <div className="reader-foot">
      <span className="sr-only" role="status" aria-live="polite">{message}</span>
      {activeBook && guide.left && <span className="swipe-guide guide-left" aria-hidden="true"><ArrowLeft size={18} strokeWidth={1.5} />次の一篇</span>}
      {lastChoice && <button type="button" className="undo-button" data-visible={undoVisible} onClick={undo}>戻る</button>}
      {activeBook && guide.right && <span className="swipe-guide guide-right" aria-hidden="true">栞をはさむ<ArrowRight size={18} strokeWidth={1.5} /></span>}
      {/* Swiping and the arrow keys are the main controls. These stay out of sight until focused. */}
      <div className="choice-buttons">
        <button type="button" className="secondary-button" onClick={() => void choose(false)} disabled={!activeBook}>次の一篇</button>
        <button type="button" className="primary-button" onClick={() => void choose(true)} disabled={!activeBook}>栞をはさむ</button>
      </div>
    </div>
  </motion.div>;
}
