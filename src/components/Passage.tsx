import { memo, type CSSProperties, type ReactNode } from 'react';
import type { Book } from '@/lib/books';
import { splitPassage } from '@/lib/passage';

const delay = (index: number) => ({ '--writing-delay': `${index * 12}ms` }) as CSSProperties;

/** The opening of a work, with readings. `writing` makes it appear one character at a time. */
export const Passage = memo(function Passage({ book, writing = false, className = '' }: { book: Book; writing?: boolean; className?: string }) {
  const text = (characters: string[], start: number): ReactNode => writing
    ? characters.map((character, index) => <span key={index} className="writing-character" style={delay(start + index)}>{character}</span>)
    : characters.join('');
  return <div className={`reading-text ${className}`}>
    {/* Assistive technology reads the full text once instead of single characters. */}
    {writing && <p className="sr-only">{book.content}</p>}
    {splitPassage(book).map(({ gap, runs }, index) => <p key={index} className="passage-paragraph" data-gap={gap} aria-hidden={writing || undefined}>
      {runs.map(({ characters, start, reading }) => reading
        ? <ruby key={start}>{text(characters, start)}<rt className={writing ? 'writing-character' : undefined} style={writing ? delay(start + characters.length) : undefined}>{reading}</rt></ruby>
        : <span key={start}>{text(characters, start)}</span>)}
    </p>)}
  </div>;
});
