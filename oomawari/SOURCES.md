# 大回りジェネレータの出典

きまり・料金・路線データを何と照らし合わせたかの一覧です（2026-12-23 に照合）。きまりは `rules.js`、路線・料金は `data.js` にあり、`tests/law-test.js` が「できる例」と「できない例」を確かめます。

## 大回りのきまり

| きまり | もと |
|---|---|
| 経路は自由（同じ駅を2度通らない・途中下車しない）、運賃はいちばん安い経路 | [JR東日本 きっぷあれこれ「大都市近郊区間」](https://www.jreast.co.jp/kippu/1103.html)、[旅客営業規則 157条2項](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/11.html) |
| 東京近郊区間の範囲（新幹線は入らない）、途中下車できない | [旅客営業規則 156条2号](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 有効期間は1日。紙のきっぷは、入ったあとなら0時をすぎても着駅まで | [旅客営業規則 154条・155条](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/index.html) |
| 一周・6の字（環状線一周で打ち切る） | [旅客営業規則 26条](https://www.jreast.co.jp/ryokaku/02_hen/02_syo/02_setsu/index.html)、[68条4項](https://www.jreast.co.jp/ryokaku/02_hen/03_syo/01_setsu/02.html) |
| 折り返してよい区間 | [旅客営業規則 160条の2〜160条の7](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/12.html) |
| Suica（入った日だけ・一周はできない・使えない駅） | [ICカード乗車券取扱規則 PDF](https://www.jreast.co.jp/kippu/yakkan/pdf/ic_card.pdf) |
| グリーン券・特急券のキロ（品川〜鶴見、日暮里〜赤羽、赤羽〜品川を通りぬけるとき） | [旅客営業規則 69条](https://www.jreast.co.jp/ryokaku/02_hen/03_syo/01_setsu/03.html)、[70条・70条の2](https://www.jreast.co.jp/ryokaku/02_hen/03_syo/01_setsu/04.html) |
| グリーン券1枚で乗りつげないところ | [旅客営業規則 58条4項](https://www.jreast.co.jp/ryokaku/02_hen/02_syo/08_setsu/index.html)、[普通列車グリーン車 料金・きっぷ](https://www.jreast.co.jp/kippu/15.html) |
| 特急券は1つの列車に1枚 | [旅客営業規則 57条](https://www.jreast.co.jp/ryokaku/02_hen/02_syo/07_setsu/02.html) |

## 運賃と料金

| 項目 | もと |
|---|---|
| 運賃表（幹線・地方交通線、紙とIC）、特定区間運賃 | [JR東日本 運賃改定パンフレット PDF](https://www.jreast.co.jp/2026unchin-kaitei/assets/pdf/pamphlet.pdf)、[旅客営業規則 別表第2号 PDF](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou02.pdf) |
| 地方交通線の一覧 | [旅客営業規則 別表第1号 PDF](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf) |
| 東京山手線内・東京都区内・横浜市内などの駅から遠くへ行くときの計算 | [旅客営業規則 86条・87条](https://www.jreast.co.jp/ryokaku/02_hen/03_syo/02_setsu/14.html)、[きっぷあれこれ](https://www.jreast.co.jp/kippu/1104.html) |
| 換算キロ・端数 | [旅客営業規則 14条の2](https://www.jreast.co.jp/ryokaku/02_hen/01_syo/01_setsu/02.html) |
| 普通列車のグリーン料金 | [普通列車グリーン車 料金・きっぷ](https://www.jreast.co.jp/kippu/15.html) |
| 首都圏の特急料金 | [JR東日本 特急料金（首都圏）](https://www.jreast.co.jp/kippu/1206.html) |
| A特急料金（成田空港を発着する成田エクスプレス）、B特急料金（草津・四万） | [A特急料金](https://www.jreast.co.jp/kippu/1203.html)、[B特急料金](https://www.jreast.co.jp/kippu/1204.html) |
| サフィール踊り子（運賃との合計が、この表と合うことを law-test.js で確かめている） | [料金表 PDF](https://www.jreast.co.jp/saphir/assets/pdf/saphir_price202603.pdf) |

## 路線ごとの駅と営業キロ

線ごとの営業キロの合計は、JR東日本の[線区別の営業キロ一覧 PDF](https://www.jreast.co.jp/rosen_avr/pdf/rosen02.pdf)と合わせてあります（`tests/line-km.json`、law-test.js で確認）。駅ごとのキロは公式の一覧が無いので、下のページを見くらべて決めました。

| 線 | 区間 | 駅ごとのキロを見たページ |
|---|---|---|
| 東海道本線 | 東京〜熱海 | [英語版Wikipedia](https://en.wikipedia.org/wiki/T%C5%8Dkaid%C5%8D_Main_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Keihin%E2%80%93T%C5%8Dhoku_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Yokosuka_Line) |
| 東海道本線（品鶴線） | 品川〜西大井〜新川崎〜鶴見 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Yokosuka_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Sh%C5%8Dnan%E2%80%93Shinjuku_Line)、[trafficnews.jp](https://trafficnews.jp/post/91646) |
| 東海道本線（羽沢線） | 鶴見〜羽沢横浜国大 | [JR東日本](https://www.jreast.co.jp/press/2018/20190229.pdf)、[trafficnews.jp](https://trafficnews.jp/post/91646) |
| 横須賀線 | 大船〜久里浜 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Yokosuka_Line)、[JR東日本 時刻表](https://timetables.jreast.co.jp/cgi-bin/st_search.cgi?rosen=67) |
| 伊東線 | 熱海〜伊東 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Ito_Line)、[JR東日本](https://www.jreast.co.jp/rosen_avr/pdf/rosen02.pdf) |
| 山手線 | 品川〜新宿〜池袋〜田端 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Yamanote_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Keihin–Tōhoku_Line) |
| 赤羽線 | 池袋〜板橋〜赤羽 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Saikyō_Line) |
| 東北本線 | 東京〜王子〜大宮〜小山〜宇都宮〜黒磯 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Utsunomiya_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Keihin–Tōhoku_Line) |
| 東北本線（尾久経由） | 日暮里〜尾久〜赤羽 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Utsunomiya_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/東北本線) |
| 東北本線（埼京線） | 赤羽〜武蔵浦和〜大宮 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Saikyō_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/東北本線) |
| 日光線 | 宇都宮〜日光 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Nikkō_Line) |
| 烏山線 | 宝積寺〜烏山 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Karasuyama_Line) |
| 中央本線 | 神田〜御茶ノ水〜代々木 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Ch%C5%AB%C5%8D_Line_%28Rapid%29)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Chuo-Sobu_Line)、[ekitan.com](https://ekitan.com/transit/fare/sf-1533/st-1709) |
| 中央本線 | 新宿〜八王子〜高尾〜塩尻（みどり湖経由） | [英語版Wikipedia](https://en.wikipedia.org/wiki/Ch%C5%AB%C5%8D_Line_%28Rapid%29)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Ch%C5%AB%C5%8D_Main_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Chuo-Sobu_Line) |
| 中央本線（辰野支線） | 岡谷〜辰野〜塩尻 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Ch%C5%AB%C5%8D_Main_Line) |
| 青梅線 | 立川〜奥多摩 | [英語版Wikipedia](https://en.wikipedia.org/wiki/%C5%8Cme_Line) |
| 五日市線 | 拝島〜武蔵五日市 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Itsukaichi_Line) |
| 上越線 | 高崎〜水上 | [英語版Wikipedia](https://en.wikipedia.org/wiki/J%C5%8Detsu_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Minakami_Station)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 吾妻線 | 渋川〜大前 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Agatsuma_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Naganohara-Kusatsuguchi_Station)、[英語版Wikipedia](https://en.wikipedia.org/wiki/%C5%8Cmae_Station)、[Wikipediaの写し](https://ja.wikid.org/%E5%90%BE%E5%A6%BB%E7%B7%9A)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 両毛線 | 小山〜新前橋 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Ry%C5%8Dm%C5%8D_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Iwajuku_Station)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 信越本線 | 高崎〜横川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Shin%27etsu_Main_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 篠ノ井線 | 塩尻〜篠ノ井 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Shinonoi_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 信越本線 | 篠ノ井〜長野 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Shin%27etsu_Main_Line)、[英語版Wikipedia](https://en.wikipedia.org/wiki/Shinonoi_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 大糸線 | 松本〜白馬 | [英語版Wikipedia](https://en.wikipedia.org/wiki/%C5%8Cito_Line)、[JR東日本 時刻表](https://timetables.jreast.co.jp/cgi-bin/st_search.cgi?rosen=14)、[ekitan.com](https://ekitan.com/transit/railway-map/line/44601)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 小海線 | 小淵沢〜野辺山 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Koumi_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/beppyou/pdf/beppyou01.pdf)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 南武線 | 川崎〜立川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Nambu_Line) |
| 南武線（浜川崎支線） | 尻手〜浜川崎 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Nambu_Line) |
| 鶴見線 | 鶴見〜扇町 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Tsurumi_Line) |
| 鶴見線（海芝浦支線） | 浅野〜海芝浦 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Tsurumi_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/鶴見線) |
| 鶴見線（大川支線） | 武蔵白石〜大川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Tsurumi_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/鶴見線) |
| 横浜線 | 東神奈川〜八王子 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Yokohama_Line) |
| 根岸線 | 横浜〜大船 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Negishi_Line) |
| 相模線 | 茅ケ崎〜橋本 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Sagami_Line) |
| 八高線 | 八王子〜倉賀野 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Hachikō_Line)、[Wikipediaの写し](https://ja.wikid.org/%E5%85%AB%E9%AB%98%E7%B7%9A)、[railway.jr-central.co.jp](https://railway.jr-central.co.jp/ticket-rule/cjr-regulation/_pdf/000045167.pdf) |
| 川越線 | 大宮〜高麗川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Kawagoe_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/川越線)、[railway.jr-central.co.jp](https://railway.jr-central.co.jp/ticket-rule/cjr-regulation/_pdf/000045167.pdf) |
| 高崎線 | 大宮〜高崎 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Takasaki_Line)、[railway.jr-central.co.jp](https://railway.jr-central.co.jp/ticket-rule/cjr-regulation/_pdf/000045167.pdf) |
| 武蔵野線 | 府中本町〜西船橋 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Musashino_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/武蔵野線)、[railway.jr-central.co.jp](https://railway.jr-central.co.jp/ticket-rule/cjr-regulation/_pdf/000045167.pdf) |
| 常磐線 | 日暮里〜浪江 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Jōban_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 水戸線 | 小山〜友部 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Mito_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 水郡線 | 水戸〜常陸大子 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Suigun_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 水郡線 | 上菅谷〜常陸太田 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Suigun_Line)、[JR東日本](https://www.jreast.co.jp/ryokaku/02_hen/04_syo/02_setsu/02.html) |
| 総武本線 | 東京〜銚子 | [Wikipediaの写し](https://ja.wikid.org/%E7%B7%8F%E6%AD%A6%E6%9C%AC%E7%B7%9A)、[Wikipediaの写し](https://ja.wikid.org/%E4%B8%AD%E5%A4%AE%E3%83%BB%E7%B7%8F%E6%AD%A6%E7%B7%A9%E8%A1%8C%E7%B7%9A)、[ekitan.com](https://ekitan.com/transit/fare/sf-2808/st-2353)、[ekitan.com](https://ekitan.com/transit/fare/sf-2837/st-2809) |
| 総武本線 | 錦糸町〜御茶ノ水 | [Wikipediaの写し](https://ja.wikid.org/%E7%B7%8F%E6%AD%A6%E6%9C%AC%E7%B7%9A)、[Wikipediaの写し](https://ja.wikid.org/%E4%B8%AD%E5%A4%AE%E3%83%BB%E7%B7%8F%E6%AD%A6%E7%B7%A9%E8%A1%8C%E7%B7%9A)、[ekitan.com](https://ekitan.com/transit/fare/sf-3284/st-2693) |
| 成田線 | 佐倉〜松岸 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Narita_Line) |
| 成田線 | 我孫子〜成田 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Narita_Line) |
| 成田線 | 成田〜成田空港 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Narita_Line) |
| 鹿島線 | 香取〜鹿島サッカースタジアム | [日本語版Wikipedia](https://ja.wikipedia.org/wiki/%E9%B9%BF%E5%B3%B6%E7%B7%9A) |
| 京葉線 | 東京〜蘇我 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Keiy%C5%8D_Line) |
| 京葉線 | 市川塩浜〜西船橋 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Keiy%C5%8D_Line) |
| 京葉線 | 西船橋〜南船橋 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Keiy%C5%8D_Line) |
| 外房線 | 千葉〜安房鴨川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Sotob%C5%8D_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/%E5%A4%96%E6%88%BF%E7%B7%9A) |
| 内房線 | 蘇我〜安房鴨川 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Uchib%C5%8D_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/%E5%86%85%E6%88%BF%E7%B7%9A) |
| 東金線 | 大網〜成東 | [英語版Wikipedia](https://en.wikipedia.org/wiki/T%C5%8Dgane_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/%E6%9D%B1%E9%87%91%E7%B7%9A) |
| 久留里線 | 木更津〜上総亀山 | [英語版Wikipedia](https://en.wikipedia.org/wiki/Kururi_Line)、[日本語版Wikipedia](https://ja.wikipedia.org/wiki/%E4%B9%85%E7%95%99%E9%87%8C%E7%B7%9A) |

## 列車の停まる駅・直通・本数

JR東日本の[時刻表](https://timetables.jreast.co.jp/)の駅のページと列車のページ（2026年10月〜2027年1月の版）で確かめました。本数は平日の日中の目安です。

| 確かめたこと | 見たページ |
|---|---|
| 常磐線 上野〜東京〜品川の本数 | [2701/timetable/tt1184/1184020.html](https://timetables.jreast.co.jp/2701/timetable/tt1184/1184020.html) |
| 京浜東北線 南浦和〜大宮の本数 | [2701/timetable/tt0350/0350140.html](https://timetables.jreast.co.jp/2701/timetable/tt0350/0350140.html) |
| 東海道線 小田原〜熱海の本数 | [2611/timetable/tt0526/0526010.html](https://timetables.jreast.co.jp/2611/timetable/tt0526/0526010.html)、[2701/timetable/tt0934/0934070.html](https://timetables.jreast.co.jp/2701/timetable/tt0934/0934070.html) |
| 高崎線 籠原〜高崎の本数 | [2701/timetable/tt0934/0934070.html](https://timetables.jreast.co.jp/2701/timetable/tt0934/0934070.html)、[2701/timetable/tt1638/1638020.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638020.html) |
| 湘南新宿ライン(高崎線系統) 大宮〜籠原の本数 | [2701/timetable/tt1638/1638040.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638040.html) |
| 宇都宮線 小山〜宇都宮の本数 | [2701/timetable/tt1638/1638020.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638020.html) |
| 埼京線 赤羽〜武蔵浦和の停車駅 | [2701/train/060/060201.html](https://timetables.jreast.co.jp/2701/train/060/060201.html)、[2701/timetable/tt1525/1525010.html](https://timetables.jreast.co.jp/2701/timetable/tt1525/1525010.html) |
| 武蔵野線 南船橋〜海浜幕張の本数 | [2701/timetable/tt1525/1525030.html](https://timetables.jreast.co.jp/2701/timetable/tt1525/1525030.html) |
| 川越線 川越〜高麗川だけの列車 | [2612/timetable/tt0525/0525010.html](https://timetables.jreast.co.jp/2612/timetable/tt0525/0525010.html) |
| 京浜東北線の快速の停車駅(平日・土休日) | [2701/train/050/052961.html](https://timetables.jreast.co.jp/2701/train/050/052961.html)、[2701/train/105/105381.html](https://timetables.jreast.co.jp/2701/train/105/105381.html)、[2701/timetable/tt0350/0350140.html](https://timetables.jreast.co.jp/2701/timetable/tt0350/0350140.html) |
| 京浜東北・根岸線 横浜〜大船の本数 | [2701/timetable/tt0350/0350140.html](https://timetables.jreast.co.jp/2701/timetable/tt0350/0350140.html) |
| 湘南新宿ライン 宇都宮線系統の停車駅と本数 | [2612/train/035/035791.html](https://timetables.jreast.co.jp/2612/train/035/035791.html)、[2701/timetable/tt1638/1638040.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638040.html)、[2612/timetable/tt1527/1527030.html](https://timetables.jreast.co.jp/2612/timetable/tt1527/1527030.html) |
| 湘南新宿ライン 高崎線系統の停車駅と本数(大宮より南) | [2612/train/035/035711.html](https://timetables.jreast.co.jp/2612/train/035/035711.html)、[2612/train/035/035671.html](https://timetables.jreast.co.jp/2612/train/035/035671.html)、[2701/timetable/tt1638/1638040.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638040.html)、[2612/timetable/tt1527/1527030.html](https://timetables.jreast.co.jp/2612/timetable/tt1527/1527030.html) |
| 上野東京ライン(高崎線の普通)の停車駅 | [2701/train/065/068531.html](https://timetables.jreast.co.jp/2701/train/065/068531.html) |
| 東海道線 東京〜茅ケ崎の本数 | [2611/timetable/tt0526/0526010.html](https://timetables.jreast.co.jp/2611/timetable/tt0526/0526010.html)、[2701/timetable/tt1638/1638020.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638020.html) |
| 東海道線 茅ケ崎〜小田原の本数 | [2611/timetable/tt0526/0526010.html](https://timetables.jreast.co.jp/2611/timetable/tt0526/0526010.html) |
| 横須賀線 品川〜逗子の本数 | [2612/timetable/tt1527/1527050.html](https://timetables.jreast.co.jp/2612/timetable/tt1527/1527050.html) |
| 相鉄線直通の停車駅・行先・本数 | [2610/timetable/tt1749/1749020.html](https://timetables.jreast.co.jp/2610/timetable/tt1749/1749020.html)、[2610/train/055/059371.html](https://timetables.jreast.co.jp/2610/train/055/059371.html) |
| 埼京線 武蔵浦和〜大宮・大宮〜川越の本数と直通 | [2701/timetable/tt1525/1525010.html](https://timetables.jreast.co.jp/2701/timetable/tt1525/1525010.html)、[2701/train/060/060201.html](https://timetables.jreast.co.jp/2701/train/060/060201.html) |
| 武蔵野線 府中本町方面〜東京・南船橋の本数 | [2701/timetable/tt1525/1525030.html](https://timetables.jreast.co.jp/2701/timetable/tt1525/1525030.html) |
| 川越〜高麗川〜八王子の直通の本数 | [2612/timetable/tt0525/0525010.html](https://timetables.jreast.co.jp/2612/timetable/tt0525/0525010.html) |
| 日光線の本数 | [2701/timetable/tt0248/0248070.html](https://timetables.jreast.co.jp/2701/timetable/tt0248/0248070.html) |
| 宇都宮〜黒磯の本数 | [2612/timetable/tt0248/0248050.html](https://timetables.jreast.co.jp/2612/timetable/tt0248/0248050.html) |
| 横浜線 東神奈川〜横浜〜桜木町 | [2701/timetable/tt0740/0740020.html](https://timetables.jreast.co.jp/2701/timetable/tt0740/0740020.html)、[2612/timetable/tt1276/1276010.html](https://timetables.jreast.co.jp/2612/timetable/tt1276/1276010.html) |
| 横浜線 東神奈川〜橋本 | [2612/timetable/tt1276/1276010.html](https://timetables.jreast.co.jp/2612/timetable/tt1276/1276010.html) |
| 横浜線 橋本〜八王子 | [2612/timetable/tt1276/1276010.html](https://timetables.jreast.co.jp/2612/timetable/tt1276/1276010.html) |
| 根岸線 京浜東北線 | [2701/timetable/tt0740/0740010.html](https://timetables.jreast.co.jp/2701/timetable/tt0740/0740010.html)、[2701/timetable/tt0740/0740020.html](https://timetables.jreast.co.jp/2701/timetable/tt0740/0740020.html) |
| 鶴見線 大川支線の本数 | [2612/timetable/tt1025/1025010.html](https://timetables.jreast.co.jp/2612/timetable/tt1025/1025010.html)、[2612/timetable-v/661d2.html](https://timetables.jreast.co.jp/2612/timetable-v/661d2.html)、[2611/timetable-v/661d1p.html](https://timetables.jreast.co.jp/2611/timetable-v/661d1p.html) |
| 大川行きは武蔵白石に停まらない | [2612/timetable-v/661d2.html](https://timetables.jreast.co.jp/2612/timetable-v/661d2.html)、[2611/timetable-v/661d1p.html](https://timetables.jreast.co.jp/2611/timetable-v/661d1p.html) |
| 鶴見線 海芝浦行き | [2612/timetable/tt1025/1025010.html](https://timetables.jreast.co.jp/2612/timetable/tt1025/1025010.html)、[2611/timetable-v/661d1p.html](https://timetables.jreast.co.jp/2611/timetable-v/661d1p.html) |
| 鶴見線 本線の本数 | [2612/timetable/tt1025/1025010.html](https://timetables.jreast.co.jp/2612/timetable/tt1025/1025010.html) |
| 中央線快速 土休日の通過 | [2701/train/160/160301.html](https://timetables.jreast.co.jp/2701/train/160/160301.html) |
| 青梅線 日中の中央線直通 | [2701/timetable/tt0958/0958030.html](https://timetables.jreast.co.jp/2701/timetable/tt0958/0958030.html)、[2701/timetable/tt0303/0303020.html](https://timetables.jreast.co.jp/2701/timetable/tt0303/0303020.html) |
| 五日市線 日中の中央線・立川直通 | [2701/timetable/tt0958/0958030.html](https://timetables.jreast.co.jp/2701/timetable/tt0958/0958030.html) |
| 南武線 快速 | [2701/timetable-v/703u1.html](https://timetables.jreast.co.jp/2701/timetable-v/703u1.html) |
| 上越線 渋川〜水上 | [2612/timetable/tt1474/1474020.html](https://timetables.jreast.co.jp/2612/timetable/tt1474/1474020.html) |
| 信越線 高崎〜横川 | [2611/timetable/tt1631/1631010.html](https://timetables.jreast.co.jp/2611/timetable/tt1631/1631010.html) |
| 篠ノ井線 松本〜長野 | [2612/timetable/tt1444/1444020.html](https://timetables.jreast.co.jp/2612/timetable/tt1444/1444020.html) |
| 大糸線 信濃大町〜白馬 | [2701/timetable/tt1216/1216020.html](https://timetables.jreast.co.jp/2701/timetable/tt1216/1216020.html) |
| 小海線 小淵沢〜野辺山 | [2701/timetable/tt0707/0707010.html](https://timetables.jreast.co.jp/2701/timetable/tt0707/0707010.html) |
| 中央本線 小淵沢〜塩尻(みどり湖まわり) | [2612/timetable/tt0707/0707020.html](https://timetables.jreast.co.jp/2612/timetable/tt0707/0707020.html) |
| 中央本線 辰野〜塩尻 | [2701/timetable/tt0774/0774040.html](https://timetables.jreast.co.jp/2701/timetable/tt0774/0774040.html) |
| 中央本線 甲府〜小淵沢 | [2701/timetable/tt0671/0671010.html](https://timetables.jreast.co.jp/2701/timetable/tt0671/0671010.html) |
| 総武線快速 上総一ノ宮直通 通過駅 | [2701/train/110/114081.html](https://timetables.jreast.co.jp/2701/train/110/114081.html) |
| 総武線快速 上総一ノ宮直通 日中の本数 | [2701/timetable/tt0920/0920030.html](https://timetables.jreast.co.jp/2701/timetable/tt0920/0920030.html)、[2701/timetable/tt0859/0859010.html](https://timetables.jreast.co.jp/2701/timetable/tt0859/0859010.html)、[2701/timetable/tt0439/0439020.html](https://timetables.jreast.co.jp/2701/timetable/tt0439/0439020.html) |
| 外房線 普通・京葉線快速の本数 | [2701/timetable/tt0920/0920030.html](https://timetables.jreast.co.jp/2701/timetable/tt0920/0920030.html)、[2701/timetable/tt0439/0439020.html](https://timetables.jreast.co.jp/2701/timetable/tt0439/0439020.html) |
| 京葉線快速の外房線内 | [2701/train/160/164591.html](https://timetables.jreast.co.jp/2701/train/160/164591.html) |
| 我孫子支線 上野直通 | [2701/timetable-v/215d1.html](https://timetables.jreast.co.jp/2701/timetable-v/215d1.html) |
| 水戸線 友部〜水戸 | [2612/timetable-v/246d1.html](https://timetables.jreast.co.jp/2612/timetable-v/246d1.html) |
| 水戸線 小山〜友部 | [2612/timetable-v/246d1.html](https://timetables.jreast.co.jp/2612/timetable-v/246d1.html) |
| 水郡線 水戸〜上菅谷 | [2701/timetable-v/243d1.html](https://timetables.jreast.co.jp/2701/timetable-v/243d1.html)、[2701/timetable-v/243u1.html](https://timetables.jreast.co.jp/2701/timetable-v/243u1.html)、[2612/timetable-v/243d1.html](https://timetables.jreast.co.jp/2612/timetable-v/243d1.html) |
| 水郡線 上菅谷〜常陸太田 | [2701/timetable-v/243d1.html](https://timetables.jreast.co.jp/2701/timetable-v/243d1.html)、[2701/timetable-v/243u1.html](https://timetables.jreast.co.jp/2701/timetable-v/243u1.html) |
| 水郡線 上菅谷〜常陸大宮 | [2701/timetable-v/243d1.html](https://timetables.jreast.co.jp/2701/timetable-v/243d1.html)、[2701/timetable-v/243u1.html](https://timetables.jreast.co.jp/2701/timetable-v/243u1.html) |
| 水郡線 常陸大宮〜常陸大子 | [2701/timetable-v/243d1.html](https://timetables.jreast.co.jp/2701/timetable-v/243d1.html)、[2701/timetable-v/243u1.html](https://timetables.jreast.co.jp/2701/timetable-v/243u1.html) |
| 常磐線 取手〜友部の本数 | [2701/timetable/tt1011/1011010.html](https://timetables.jreast.co.jp/2701/timetable/tt1011/1011010.html) |
| 常磐線 友部〜水戸 | [2701/timetable/tt1011/1011010.html](https://timetables.jreast.co.jp/2701/timetable/tt1011/1011010.html) |
| 常磐線 水戸〜高萩 | [2701/timetable/tt1471/1471010.html](https://timetables.jreast.co.jp/2701/timetable/tt1471/1471010.html) |
| 常磐線 高萩〜いわき | [2701/timetable/tt1471/1471010.html](https://timetables.jreast.co.jp/2701/timetable/tt1471/1471010.html) |
| 常磐線 いわき〜浪江 | [2701/timetable/tt0166/0166010.html](https://timetables.jreast.co.jp/2701/timetable/tt0166/0166010.html) |
| 鹿島線 | [2612/timetable-v/214d1.html](https://timetables.jreast.co.jp/2612/timetable-v/214d1.html) |
| 成田線 佐原〜松岸 | [2701/timetable/tt0993/0993020.html](https://timetables.jreast.co.jp/2701/timetable/tt0993/0993020.html) |
| 総武本線 佐倉〜成東 | [2612/timetable/tt1290/1290010.html](https://timetables.jreast.co.jp/2612/timetable/tt1290/1290010.html) |
| 総武本線 成東〜銚子 | [2612/timetable/tt1290/1290010.html](https://timetables.jreast.co.jp/2612/timetable/tt1290/1290010.html) |
| 成田線 千葉〜佐倉の普通 | [2612/timetable/tt1290/1290010.html](https://timetables.jreast.co.jp/2612/timetable/tt1290/1290010.html) |
| 東千葉の通過 | [2612/timetable/tt1290/1290010.html](https://timetables.jreast.co.jp/2612/timetable/tt1290/1290010.html)、[2701/train/110/114081.html](https://timetables.jreast.co.jp/2701/train/110/114081.html) |
| 久留里線 木更津〜久留里 | [2701/timetable/tt0547/0547030.html](https://timetables.jreast.co.jp/2701/timetable/tt0547/0547030.html) |
| 外房線 上総一ノ宮〜安房鴨川 | [2701/timetable/tt0439/0439010.html](https://timetables.jreast.co.jp/2701/timetable/tt0439/0439010.html) |
| 内房線 君津〜館山〜安房鴨川 | [2701/timetable/tt0969/0969010.html](https://timetables.jreast.co.jp/2701/timetable/tt0969/0969010.html) |
| 内房線 蘇我〜君津の本数 | [2701/timetable/tt0920/0920010.html](https://timetables.jreast.co.jp/2701/timetable/tt0920/0920010.html) |
| 東金線 | [2701/timetable/tt0304/0304030.html](https://timetables.jreast.co.jp/2701/timetable/tt0304/0304030.html) |
| 京葉線の快速 | [2701/train/160/164591.html](https://timetables.jreast.co.jp/2701/train/160/164591.html)、[2701/timetable/tt0859/0859010.html](https://timetables.jreast.co.jp/2701/timetable/tt0859/0859010.html) |
| 東京近郊区間の線と区間(156条2号イ) | [2701/timetable-v/240d1.html](https://timetables.jreast.co.jp/2701/timetable-v/240d1.html) |
| 成田線(我孫子支線)上野→成田の停車駅 | [2610/train/080/080981.html](https://timetables.jreast.co.jp/2610/train/080/080981.html) |
| 成田線(我孫子支線)上野始発の本数 | [2701/timetable-v/215d1.html](https://timetables.jreast.co.jp/2701/timetable-v/215d1.html) |
| 佐倉駅 成田線下り 平日12・13時台 | [2701/timetable/tt0739/0739010.html](https://timetables.jreast.co.jp/2701/timetable/tt0739/0739010.html) |
| 取手駅 常磐線下り 平日12・13時台 | [2701/timetable/tt1077/1077010.html](https://timetables.jreast.co.jp/2701/timetable/tt1077/1077010.html) |
| 逗子駅 横須賀線下り 平日12・13時台 | [2701/timetable/tt0899/0899010.html](https://timetables.jreast.co.jp/2701/timetable/tt0899/0899010.html) |
| 上野駅 京浜東北線南行 平日12時台 | [2701/timetable/tt0204/0204120.html](https://timetables.jreast.co.jp/2701/timetable/tt0204/0204120.html) |
| 横浜駅 京浜東北線北行 平日12時台 | [2701/timetable/tt1638/1638090.html](https://timetables.jreast.co.jp/2701/timetable/tt1638/1638090.html) |
| 埼京線の快速と各駅停車 | [2701/timetable/tt1525/1525020.html](https://timetables.jreast.co.jp/2701/timetable/tt1525/1525020.html)、[2701/timetable/tt0108/0108010.html](https://timetables.jreast.co.jp/2701/timetable/tt0108/0108010.html)、[2701/timetable/tt0290/0290010.html](https://timetables.jreast.co.jp/2701/timetable/tt0290/0290010.html) |
| 東海道線 熱海行の始発駅 | [2611/train/065/068641.html](https://timetables.jreast.co.jp/2611/train/065/068641.html)、[2611/train/040/040171.html](https://timetables.jreast.co.jp/2611/train/040/040171.html) |

## 駅の場所

路線図と「近くの駅」に使う緯度・経度は、npm の [japan-train-data](https://www.npmjs.com/package/japan-train-data)（MIT）と、前からのデータを見くらべて、0.2km より離れていた駅を直しました。
