import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBook } from '../src/lib/books.ts';
import { splitPassage } from '../src/lib/passage.ts';

const shape = (book) => splitPassage(book).map(({ gap, runs }) => [gap, runs.map(run => run.characters.join('') + (run.reading ? `(${run.reading})` : '')).join('|')]);

test('readings are placed by character, also after characters outside the BMP', () => {
  assert.deepEqual(shape({ content: '　𢌞る猫だ。\n　名前は無い。', ruby: [[1, 1, 'まわ'], [3, 1, 'ねこ'], [8, 2, 'なまえ']] }),
    [['none', '　|𢌞(まわ)|る|猫(ねこ)|だ。'], ['paragraph', '　|名前(なまえ)|は無い。']]);
});
test('a blank line is a change of scene only when the API keeps the line breaks of the book', () => {
  const content = '　一段目。\n\n　二段目。';
  assert.deepEqual(shape({ content, ruby: [] }).map(([gap]) => gap), ['none', 'scene']);
  assert.deepEqual(shape({ content }).map(([gap]) => gap), ['none', 'paragraph']);
});
test('verse stays together and dialogue does not', () => {
  assert.deepEqual(shape({ content: 'たまごよ\nたまごよ\n\nおさらのなかで\n「はい」\n「いいえ」', ruby: [] }).map(([gap]) => gap),
    ['none', 'none', 'scene', 'paragraph', 'paragraph']);
});
test('readings that overlap, cross a line or lie outside the text are ignored without losing text', () => {
  const book = { content: '春の川\n夏の山', ruby: [[0, 2, 'あ'], [1, 1, 'い'], [2, 3, 'う'], [4, 1, 'なつ'], [90, 1, 'え']] };
  assert.deepEqual(shape(book).map(([, text]) => text), ['春の(あ)|川', '夏(なつ)|の山']);
});
test('malformed readings are dropped, and works without readings stay without them', () => {
  const work = { name: '題', author: '作', content: '猫', url: 'https://www.aozora.gr.jp/cards/1/files/1.html' };
  assert.deepEqual(normalizeBook({ ...work, ruby: [[0, 1, 'ねこ'], [0, 0, 'x'], [-1, 1, 'x'], [0, 1, 5], null] }).ruby, [[0, 1, 'ねこ']]);
  assert.equal('ruby' in normalizeBook(work), false);
});
