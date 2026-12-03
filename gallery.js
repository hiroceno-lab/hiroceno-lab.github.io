// 作品一覧と作品ページを works.js から組み立てる。島には依存しない。
(function () {
  var base = document.documentElement.dataset.base || "";
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); };

  function caption(w) {
    var line = [w.medium_en, w.year].filter(Boolean).join(", ");
    var ai = w.room === "ai" ? '<span class="ai-label">' + esc(w.ai_label_en || "") + "</span>" : "";
    return '<div class="cap"><b>' + esc(w.title_en) + "</b>" + esc(line) + ai + "</div>";
  }

  var grid = document.querySelector("[data-room]");
  if (grid) {
    var room = grid.dataset.room;
    grid.innerHTML = window.WORKS.filter(function (w) { return w.room === room; }).map(function (w) {
      return '<figure class="work" style="margin:0"><a href="' + base + "work.html?id=" + w.id + '">' +
        '<img src="' + base + w.img + '" width="' + w.w + '" height="' + w.h + '" alt="' + esc(w.title_en) + '" loading="lazy">' +
        "</a>" + caption(w) + "</figure>";
    }).join("");
  }

  var single = document.querySelector("[data-single]");
  if (single) {
    var id = new URLSearchParams(location.search).get("id");
    var w = window.WORKS.filter(function (x) { return x.id === id; })[0];
    if (!w) { single.innerHTML = "<p>Not found.</p>"; return; }
    document.title = w.title_en + " — Hiroceno";
    var rows = [
      ["Title / 題名", [w.title_en, w.title_ja].filter(Boolean).join(" / ")],
      ["Year / 制作年", w.year],
      ["Medium / 画材", [w.medium_en, w.medium_ja].filter(Boolean).join(" / ")],
      ["Note", w.note_en], ["一言", w.note_ja]
    ];
    if (w.room === "ai") rows.unshift(["About this work", [w.ai_label_en, w.ai_label_ja].filter(Boolean).join(" / ")]);
    single.innerHTML = '<img src="' + base + w.img + '" width="' + w.w + '" height="' + w.h + '" alt="' + esc(w.title_en) + '">' +
      '<dl class="meta">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
        return "<dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") +
      ['en', 'ja'].filter(function (l) { return w['interview_' + l]; }).map(function (l) {
        var L = window.INTERVIEW_LABEL || {}, who = l === 'en' ? 'Hiroceno' : '画家';
        return '<dt>' + esc(L[l] || 'Interview') + '</dt><dd class="interview">' + w['interview_' + l].map(function (qa) {
          return '<p class="q">' + esc(qa[0]) + '</p><p class="a"><b>' + who + '</b>' + esc(qa[1]) + '</p>'; }).join('') + '</dd>';
      }).join('') +
      (w.hires ? '<dd><a href="' + base + w.hires + '">High resolution</a></dd>' : "") + "</dl>";
  }
})();
