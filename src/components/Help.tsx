export default function Help() {
  return <details className="help">
    <summary>使い方</summary>
    <p className="help-lead">青空文庫の作品の冒頭を、題名と作者を伏せて一篇ずつ読みます。栞をはさむと、題名と作者が分かります。</p>
    <dl className="help-list">
      <div><dt>次の一篇へ</dt><dd>左へスワイプ、または ← キー。</dd></div>
      <div><dt>栞をはさむ</dt><dd>右へスワイプ、または → キー。</dd></div>
      <div><dt>ひとつ戻る</dt><dd>送った直後に出る「戻る」、または Ctrl+Z（Mac は ⌘Z）。</dd></div>
      <div><dt>栞と本棚</dt><dd>右上の栞の印から開きます。題名を選ぶと、冒頭を読み返す、本文を開く、本棚へ移すことができます。</dd></div>
    </dl>
    <p className="storage-note">栞と本棚は、この端末のブラウザに保存されます。ブラウザのデータを削除すると消え、別の端末とは同期されません。</p>
    <a className="source-link" href="https://www.aozora.gr.jp/" target="_blank" rel="noopener noreferrer">作品の提供：青空文庫 ↗</a>
  </details>;
}
