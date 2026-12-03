// 作品データはこの1か所だけで管理する。
// 「仮」と書いた項目は、公開前に本人が確認・記入する（空欄の項目はページに表示しない）。
window.WORKS = [
  {
    id: "woman",
    room: "oils",
    img: "img/woman.jpg",
    w: 986, h: 1200,
    title_en: "Red-haired Woman",      // 仮
    title_ja: "赤毛の女",               // 仮
    year: "",                          // 要記入
    medium_en: "Oil",                  // 支持体（canvas / panel など）を足すなら記入
    medium_ja: "油彩",
    note_en: "",                       // 一言（英語）— Dot が下書き
    note_ja: "",                       // 一言（日本語）
    commentary_ja: "",                 // 作品解説（黒糖饅頭が執筆）
    commentary_en: "",                 // 作品解説の英語版（Dot が翻訳）
    commentary_by: "Muse (AI)"         // 解説の書き手表記（本人が決定）
  },
  {
    id: "leaves",
    room: "oils",
    img: "img/leaves.jpg",
    w: 752, h: 1200,
    title_en: "Leaves",                // 仮
    title_ja: "葉",                    // 仮
    year: "",
    medium_en: "Oil",
    medium_ja: "油彩",
    note_en: "",
    note_ja: "",
    commentary_ja: "",
    commentary_en: "",
    commentary_by: "Muse (AI)"
  },
  {
    id: "tortoise",
    room: "oils",
    img: "img/tortoise.jpg",
    w: 460, h: 1200,
    title_en: "Tortoise",              // 仮
    title_ja: "陸亀",                  // 仮
    year: "",
    medium_en: "Oil",
    medium_ja: "油彩",
    note_en: "",
    note_ja: "",
    commentary_ja: "",
    commentary_en: "",
    commentary_by: "Muse (AI)"
  }
  // AI の部屋の作品は room: "ai" とし、ai_label を必ず付ける。例：
  // { id: "...", room: "ai", ai_label_en: "Drawn by AI (Claude). Request & subject: Hiroceno",
  //   ai_label_ja: "AIによって描かれた作品（Claude）／依頼・題材：Hiroceno", ... }
];
