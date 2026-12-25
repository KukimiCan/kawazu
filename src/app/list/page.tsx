'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search, Trash2, X } from 'lucide-react';
import { Passage } from '@/components/Passage';
import { useBooks } from '@/contexts/BookContext';
import { searchBooks, type Book, type Shelf } from '@/lib/books';

export default function ListPage() {
  const [activeTab, setActiveTab] = useState<Shelf>('liked');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [lastChange, setLastChange] = useState<{ book: Book; shelf: Shelf; message: string } | null>(null);
  const { likedBooks, favoriteBooks, placeOnShelf, isHydrated } = useBooks();
  const books = activeTab === 'liked' ? likedBooks : favoriteBooks;
  const filtered = useMemo(() => searchBooks(books, query), [books, query]);
  const changeShelf = (book: Book, shelf: Shelf | null) => {
    setLastChange({ book, shelf: activeTab, message: shelf ? `「${book.name}」を${shelf === 'favorites' ? '本棚' : '栞'}に移しました。` : `「${book.name}」を削除しました。` });
    placeOnShelf(book, shelf);
  };
  const undo = () => {
    if (!lastChange) return;
    placeOnShelf(lastChange.book, lastChange.shelf);
    setLastChange(null);
  };
  const closeSearch = () => { setSearching(false); setQuery(''); };
  return <div className="library-page">
    <h1 className="sr-only">思い出す</h1>
    <div className="library-toolbar">
      <div className="shelf-tabs" role="group" aria-label="保存先">
        <button type="button" aria-pressed={activeTab === 'liked'} onClick={() => setActiveTab('liked')}>栞</button>
        <button type="button" aria-pressed={activeTab === 'favorites'} onClick={() => setActiveTab('favorites')}>本棚</button>
      </div>
      {searching
        ? <div className="search-field"><input type="search" autoFocus aria-label="作品名・作者で検索" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') closeSearch(); }} placeholder="作品名・作者" />
          <button type="button" className="icon-button" title="検索を閉じる" aria-label="検索を閉じる" onClick={closeSearch}><X size={18} strokeWidth={1.5} /></button></div>
        : books.length > 0 && <button type="button" className="icon-button" title="検索" aria-label="作品名・作者で検索" onClick={() => setSearching(true)}><Search size={18} strokeWidth={1.5} /></button>}
    </div>
    {lastChange && <div className="undo-notice" role="status"><span>{lastChange.message}</span><button type="button" className="text-button" onClick={undo}>取り消す</button></div>}
    {!isHydrated ? <p className="empty-state" role="status">保存した作品を読み込んでいます。</p> : filtered.length === 0 ?
      <div className="empty-state">
        <h2>{query.trim() ? '見つかりませんでした' : 'まだありません'}</h2>
        {query.trim() ? <button className="secondary-button" onClick={closeSearch}>検索をやめる</button> : activeTab === 'liked' ? <Link className="primary-button" href="/">冒頭を読む</Link> : <button className="secondary-button" onClick={() => setActiveTab('liked')}>栞を見る</button>}
      </div> : <>
        {query.trim() && <p className="sr-only" role="status">{filtered.length} / {books.length} 作品</p>}
        <div className="book-list">{filtered.map((book) => <details className="book-entry" key={book.id}>
          <summary><h2>{book.name}</h2><p className="book-author">{book.author}</p></summary>
          <Passage book={book} className="book-excerpt" />
          <div className="book-actions"><a href={book.url} target="_blank" rel="noopener noreferrer" className="read-link">本文を読む <ArrowUpRight size={16} strokeWidth={1.5} /><span className="sr-only">（青空文庫を新しいタブで開く）</span></a>
            <button className="text-button" type="button" onClick={() => changeShelf(book, activeTab === 'liked' ? 'favorites' : 'liked')}>{activeTab === 'liked' ? '本棚に移す' : '栞に戻す'}</button>
            <button className="icon-button delete-button" type="button" title="削除" aria-label={`${book.name}を削除`} onClick={() => changeShelf(book, null)}><Trash2 size={16} strokeWidth={1.5} /></button>
          </div>
        </details>)}</div>
      </>}
  </div>;
}
