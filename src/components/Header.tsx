'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { BookOpen, Bookmark, Type } from 'lucide-react';
import { type AppFont, FONT_OPTIONS, type TextSize, useDisplay } from '@/contexts/DisplayContext';
import { useBooks } from '@/contexts/BookContext';
import Help from './Help';
import Dialog from './Dialog';

export default function Header() {
  const pathname = usePathname();
  const { font, setFont, textSize, setTextSize, preferenceError } = useDisplay();
  const { storageError } = useBooks();
  const [open, setOpen] = useState(false);
  const inLibrary = pathname === '/list';
  return <>
    <a className="skip-link" href="#main-content">本文へ移動</a>
    <header className="site-header">
      <nav className="header-inner" aria-label="メインナビゲーション">
        <Link href="/" className="wordmark" aria-label="kawazu ホーム">kawazu</Link>
        <div className="header-tools">
          {inLibrary
            ? <Link href="/" className="icon-button" title="出会う" aria-label="出会う"><BookOpen size={20} strokeWidth={1.5} /></Link>
            : <Link href="/list" className="icon-button" title="思い出す" aria-label="思い出す（栞と本棚）"><Bookmark size={20} strokeWidth={1.5} /></Link>}
          <button className="icon-button" type="button" title="設定と使い方" aria-label="設定と使い方" aria-haspopup="dialog" onClick={() => setOpen(true)}><Type size={19} strokeWidth={1.5} /></button>
        </div>
      </nav>
    </header>
    {storageError && <p className="storage-warning" role="alert">{storageError}</p>}
    <Dialog open={open} onClose={() => setOpen(false)} title="設定と使い方">
      <label className="field-label" htmlFor="reading-font">書体</label>
      <select id="reading-font" value={font} onChange={(event) => setFont(event.target.value as AppFont)}>
        {FONT_OPTIONS.map((option) => <option value={option.id} key={option.id}>{option.label}</option>)}
      </select>
      <fieldset className="size-picker"><legend className="field-label">文字の大きさ</legend>
        {([['small', '小さめ'], ['medium', '標準'], ['large', '大きめ']] as [TextSize, string][]).map(([value, label]) =>
          <label key={value}><input type="radio" name="text-size" checked={textSize === value} onChange={() => setTextSize(value)} /><span>{label}</span></label>)}
      </fieldset>
      <p className="font-preview reading-text">春の川を、静かな風が渡る。</p>
      {preferenceError && <p className="storage-note" role="status">設定はこの画面に反映されますが、次回のために保存できませんでした。</p>}
      <Help />
    </Dialog>
  </>;
}
