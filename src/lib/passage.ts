import type { Book } from './books.ts';

export interface Run {
  characters: string[];
  /** Position in the whole text, counted in characters. */
  start: number;
  reading?: string;
}
export interface Paragraph {
  /** Space before it: none between lines of verse, wide where the book leaves a blank line. */
  gap: 'none' | 'paragraph' | 'scene';
  runs: Run[];
}

const VERSE_LINE_MAX = 20;
/** Prose paragraphs open with an indent, dialogue with a bracket. Short lines with neither are verse or headings. */
const isVerse = (line: string[]) => line.length <= VERSE_LINE_MAX && !/^[\s「『（〔―—]/.test(line[0]);

export function splitPassage({ content, ruby }: Pick<Book, 'content' | 'ruby'>): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  let start = 0;
  let next = 0;
  let blank = false;
  let previous: string[] | null = null;
  for (const text of content.split('\n')) {
    const line = Array.from(text);
    const end = start + line.length;
    if (!text.trim()) blank = true;
    else {
      const runs: Run[] = [];
      let cursor = start;
      const push = (to: number, reading?: string) => {
        if (to > cursor) runs.push({ characters: line.slice(cursor - start, to - start), start: cursor, ...(reading && { reading }) });
        cursor = Math.max(cursor, to);
      };
      for (; ruby && next < ruby.length && ruby[next][0] < end; next++) {
        const [at, length, reading] = ruby[next];
        if (at < cursor || at + length > end) continue;
        push(at);
        push(at + length, reading);
      }
      push(end);
      // Works without `ruby` come from the older API, which put a blank line between all paragraphs.
      const gap = !previous ? 'none' : blank && ruby ? 'scene' : isVerse(previous) && isVerse(line) ? 'none' : 'paragraph';
      paragraphs.push({ gap, runs });
      previous = line;
      blank = false;
    }
    start = end + 1;
  }
  return paragraphs;
}
