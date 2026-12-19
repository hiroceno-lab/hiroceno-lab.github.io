// 作品データはこの1か所だけで管理する。空欄の項目はページに表示しない。
// AI の部屋の作品は room: "ai" とし、ai_label_en / ai_label_ja を必ず付ける。
window.INTERVIEW_LABEL = { en: "Interview with the artist — interviewer: kokutou-manju (AI)", ja: "作者インタビュー（聞き手：黒糖饅頭）" };
window.WORKS = [
  {
    "id": "woman",
    "room": "oils",
    "img": "img/woman.jpg",
    "w": 986,
    "h": 1200,
    "title_en": "Woman with Red Hair",
    "title_ja": "赤毛の女性像",
    "year": "",
    "medium_en": "Oil, 65.2 × 53.0 cm",
    "medium_ja": "油彩、F15号（65.2 × 53.0 cm）",
    "alt_en": "Oil painting of a seated woman with red hair and a white blouse, seen in profile, against loose ochre and blue brushwork.",
    "desc_en": "Woman with Red Hair (赤毛の女性像), an oil painting by Hiroceno, F15 (65.2 × 53.0 cm). In an interview, the artist talks about painting lightly, the red hair meeting the background, and why the background would be calmer if painted today.",
    "interview_en": [
      [
        "She's clothed.",
        "At university we painted mostly nudes, so this one is unusual. As with the tortoise, I was trying to move away from heavy, paint-loaded oils and work more lightly."
      ],
      [
        "What came together?",
        "The sense that someone is really sitting there, and the brightness of the color overall. Until then my paintings tended to go dark and heavy. The red hair melts into the background around the slight turn of the face, where the form curves away."
      ],
      [
        "What would you fix now?",
        "The background behind her is a little busy. I second-guessed myself the whole time I painted this. Today it would come out calmer and better balanced."
      ]
    ],
    "interview_ja": [
      [
        "服を着た人物ですね。",
        "大学ではほとんど裸婦ばかりだったので、これは珍しい一枚です。陸亀と同じで、絵の具をたっぷり使う描き方から離れて、軽く描けないか試していました。"
      ],
      [
        "うまくいったのは？",
        "人がそこに座っている感じと、画面全体の華やかな色です。それまでの私の絵は、暗く重い色になりがちでした。髪の赤と背景が溶け合っているのは、顔の微妙な角度のあたり、形が奥へ回り込むところです。"
      ],
      [
        "今見て、直したいところは？",
        "人物の後ろの背景が、少しうるさい。迷いに迷いながら描いた絵なんです。今描けば、もっと落ち着いた、釣り合いの取れた絵になると思います。"
      ]
    ]
  },
  {
    "id": "leaves",
    "room": "oils",
    "img": "img/leaves.jpg",
    "w": 752,
    "h": 1200,
    "title_en": "Snow on a Potted Palm",
    "title_ja": "庭の鉢植え（雪）",
    "year": "",
    "medium_en": "Oil, 116.7 × 80.3 cm",
    "medium_ja": "油彩、P50号（116.7 × 80.3 cm）",
    "alt_en": "Oil painting of a potted palm seen from almost straight above, its dark green leaves edged with thick white paint as snow.",
    "desc_en": "Snow on a Potted Palm (庭の鉢植え（雪）), an oil painting by Hiroceno, P50 (116.7 × 80.3 cm): a palm seen from above with snow on its leaves, with an interview with the artist about the composition and the snow.",
    "interview_en": [
      [
        "The white on the leaves…",
        "Is snow. A tropical plant with snow on it — I wanted that clash, and the contrast of green and white. It was a potted palm in the garden, probably a kentia or a large palm very like one."
      ],
      [
        "You're looking at it from high above.",
        "Almost straight down. That composition and the leaves are what worked best; I think they catch the leaves moving in the cold wind. You can see the thick paint best in the leaves and in the shadow around the pot at the bottom."
      ],
      [
        "What bothers you about it now?",
        "The snow. It doesn't look cold enough. If I painted it today, I'd keep almost the same composition and make the snow colder."
      ]
    ],
    "interview_ja": [
      [
        "葉の白いところは……",
        "雪です。南国の植物に雪が積もっている。その取り合わせと、緑と白の対比を描きたかったんです。庭の鉢植えで、たぶんケンチャヤシか、よく似た大きなヤシです。"
      ],
      [
        "ずいぶん上から見ていますね。",
        "ほぼ真上からです。この構図と葉の描き方が、一番うまくいきました。寒風に吹かれる葉の動きが出たと思います。絵の具の厚みは、葉と、下の鉢まわりの影でよく分かります。"
      ],
      [
        "今見て、気になるところは？",
        "雪です。あまり冷たそうに見えない。今描くなら、構図はほぼそのままで、雪をもっと冷たく描きます。"
      ]
    ]
  },
  {
    "id": "tortoise",
    "room": "oils",
    "img": "img/tortoise.jpg",
    "w": 460,
    "h": 1200,
    "title_en": "The White Tortoise",
    "title_ja": "白い陸亀",
    "year": "",
    "medium_en": "Oil, cropped from a 116.7 × 91.0 cm canvas",
    "video_url": "https://youtu.be/huQXOHg8jxo",
    "video_en": "A 96-second self-critique of this painting",
    "medium_ja": "油彩、F50号（116.7 × 91.0 cm）の画面から切り出し",
    "alt_en": "Oil painting of a white tortoise, its head and right foreleg below the pale shell, painted thinly like watercolor.",
    "desc_en": "The White Tortoise (白い陸亀), an oil painting by Hiroceno of a zoo tortoise said to have lived to 200. Pale, watercolor-like oils, with an interview with the artist about the eye and the shape of the canvas.",
    "interview_en": [
      [
        "How old was this tortoise?",
        "Over 150 when I painted it. It lived at the local zoo and was said to have lived to 200. As a young painter, I found it romantic to have a piece of living history right in front of me."
      ],
      [
        "The colors are very pale.",
        "That was on purpose. The heavy look of a typical oil painting felt wrong to me, and I was trying to get the lightness of watercolor in oils. What worked best is the face, the look in its eye, and the atmosphere. The face, the right foreleg behind it, and the shell above each have the presence I was after."
      ],
      [
        "Looking at it now, what would you fix?",
        "The canvas. I painted it on an F50 and cut it down to this shape afterward. Back then it didn't occur to me to build my own stretcher. Next time I'd start with these proportions."
      ],
      [
        "How would it change if you painted it today?",
        "Back then my work leaned toward manga and anime. Today I think I'd be better at taking what works from different approaches."
      ]
    ],
    "interview_ja": [
      [
        "この陸亀、何歳だったんですか？",
        "描いた当時で150歳を超えていました。200年生きたと言われた、地元の動物園の陸亀です。若かった私には、目の前に「生きている歴史」がいることがロマンでした。"
      ],
      [
        "色がずいぶん淡いですね。",
        "わざとです。いかにも油絵らしい重たい描き方に違和感があって、油彩でも水彩のように軽く描けないか試していました。うまくいったのは顔つきと目つき、それと空気感です。顔、その後ろの右前足、上の甲羅には、狙った存在感が出たと思います。"
      ],
      [
        "今見て、直したいところは？",
        "キャンバスです。F50号に描いて、あとからこの形に切り詰めました。当時は木枠を自分で組む発想がなかったんです。次は最初からこの比率で用意します。"
      ],
      [
        "今描いたら、どう変わりますか？",
        "当時は漫画やアニメに寄った表現でした。今なら、いろいろな表現のいいところを、もっとうまく取り込めると思います。"
      ]
    ]
  }
];
