# Hiroceno — gallery

Ray Island and oil paintings by Hiroceno. Published with GitHub Pages.

作品を追加するとき: works.js に1件足したら、`node tools/render-static.mjs` を実行してからコミットする（静的な本文に加えて、作品ごとのページ works/<id>/、sitemap.xml、robots.txt も作り直される）。確認は `node tools/render-static.test.mjs`。

絵の説明ページとの行き来（way.js）: 開いたら必ず島から始める。説明ページから戻って来た時だけ、入って来た絵の所へ戻す（ブラウザの「戻る」も、ページ内の戻るリンクも）。絵は、見えている絵の中に触れた時だけ開く。トップ・/oils/・作品ページの3種類で読む。

黒猫のクロウ（crow.js）: トップと /oils/ で、カーソルの灯りを追いかける。トップでは、島が画面にある間は出さない。外すときは、この2ページの crow.js を読む1行を消す。作品ページと文字の島には入れていない。

宝物の一覧（stand.js）: トップの `treasures:` で、今の島の台にある宝物は明るいまま、まだの物だけ暗くする。島の閲覧ページ（ray-island-view）の playback.js と track.json を読むので、島の画面と同じ時刻になる。読めない時は6つとも明るい。宝物の並びを変える時は、番号（t001〜t006）も合わせる。外すときは、index.html の stand.js を読む1行を消す。
