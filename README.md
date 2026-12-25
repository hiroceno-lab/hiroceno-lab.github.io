# Hiroceno — gallery

Ray Island and oil paintings by Hiroceno. Published with GitHub Pages.

作品を追加するとき: works.js に1件足したら、`node tools/render-static.mjs` を実行してからコミットする（静的な本文に加えて、作品ごとのページ works/<id>/、sitemap.xml、robots.txt も作り直される）。確認は `node tools/render-static.test.mjs`。

黒猫のクロウ（crow.js）: トップと /oils/ で、カーソルの灯りを追いかける。トップでは、島が画面にある間は出さない。外すときは、この2ページの crow.js を読む1行を消す。作品ページと文字の島には入れていない。
