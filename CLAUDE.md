# Teri-jr/Tr

GitHub Pages で公開している個人用の学習アプリ置き場。main に push すると 1〜数分で https://teri-jr.github.io/Tr/ に反映される。

- `/`(index.html, sw.js, manifest.json, changelog.json, アイコン): 受験勉強の運行表アプリ「StudyLine」。`push-worker.js` は「閉じていても通知する」用に利用者が自分の Cloudflare Workers に貼るプログラム(StudyLine の設定画面が読み込んで合言葉を入れて表示する。GitHub Pages では動かさない)
- `vocab/`: 単語・熟語・漢字の暗記アプリ「記憶回路」(別アプリ。触るときはそちらの changelog.json を使う)
- `home/`: 学校の iPad に置く待機画面「Platform」(別アプリ。触るときは `home/index.html` の `APP_VERSION` と `home/changelog.json` を使う。番号は StudyLine と同じ「大.中.小」)。StudyLine・記憶回路の保存データを同じサイトの localStorage から読む(記憶回路の復習記録は書き込みもする)
- `oomawari/`: JRの大回り乗車のルートを見せる「大回りジェネレータ」(別アプリ)。`index.html`(見た目)と `app.js`(動き)がアプリ本体(スマホ・タブレット・PCで並びが変わる)、`railmap.js` が後ろに敷く路線図、`search-worker.js` が探索を裏で動かす係、`kiosk.html`(見た目)と `kiosk.js`(動き)が券売機モード(あそび。探しかたはアプリと同じ `search-worker.js`)、`classic.html` が 2.0.0 より前の画面(残してあるだけ)。`index.html` の `APP_VERSION`(スクリプトの `?v=` も同じ番号。`kiosk.html` の `?v=` も)と `oomawari/changelog.json` で版を管理(番号は StudyLine と同じ「大.中.小」)。`rules.js` が大回りのきまり(重複・折り返しの特例・6の字。もとの条文も書いてある。きまりを直すときはここだけ直し、`node oomawari/tests/rules-test.js` を通す)、`data.js` が路線データ(分岐駅から分岐駅までの辺・営業キロ・運転系統。手入力の目安で、差し替えるときはここを直す。分岐駅や辺を足したら `railmap.js` の置き場所も足して `node oomawari/tests/railmap-test.js` を通す)、きまり・運賃・料金・路線のもとのURLは `SOURCES.md`、できる例とできない例のテストは `node oomawari/tests/law-test.js`(どれかを直したら通す)。`engine.js` がルート探索(同じ駅を2回通らない道をさがす。画面とは別なので `node` でも動かせる)。`sw.js` は電波がないときに前回の控えを返す
- `keikyu/`: 京急 運転士タブレット風アプリ（GPS版は JR横須賀線 品川〜戸塚・JR東海道線 品川〜茅ヶ崎・JR南武線・JR京浜東北・根岸線・JR山手線・JR横浜線・JR相模線・JR八高線（電化/非電化）・東急東横線 にも切り替えられる）。`index.html` が GPS連動版、`sim.html` がシミュレーション版(どちらも1ファイル完結)。GPS版は `APP_VERSION`(keikyu/index.html 内)と `keikyu/changelog.json` で版を管理し、新しい版が出ると停車中に放送で知らせる。sim.html は版管理なし

## 更新するとき(どちらのアプリも共通)
- 変更したら、そのアプリの `APP_VERSION`(index.html 内)と `changelog.json` の先頭を同じ番号に上げ、変更点を短い日本語で書く。
  これを忘れると、開きっぱなしの端末に「新しいバージョンがあります」が出ない。
- StudyLine の番号は「大.中.小」(例 2.8.1)。不具合修正は小を+1(2.8.1→2.8.2)、新機能は中を+1して小を0(2.8.1→2.9.0)、大きな変更は大を+1して中・小を0(→3.0.0)。
  数字ごとに比べるので 2.10.0 は 2.9.0 より新しい。昔の小数の番号(2.71 など)は 2.7.1 と読み替えて比べる。
  注意: 2.71 以前の古い端末は parseFloat で比べるため、2.10.0 は 2.1 と読まれて「新しい」と出ない。古い端末が残っていそうな間は 2.9.x の次を 3.0.0 にする。
- ビルドは無し。HTML/CSS/JS をそのまま置く。
- 動作を確かめて問題がなければ、毎回たずねずに main へ直接 push して公開してよい(持ち主の指示)。確かめられなかった点は報告に書く。
- 1つのアプリの作業(ブランチ・PR)では、ほかのアプリのフォルダのファイルを変えない。
  マージや push の前に必ず最新の main を取り込み、`git diff origin/main --stat` で自分のアプリ以外のファイルが変わっていないことを確かめる(古い main から作ったブランチをそのままマージすると、ほかのアプリが古い版に戻る)。
- 個人情報(本名・メール・トークン)をファイルに入れない。
- push 後は、確認用に `https://teri-jr.github.io/Tr/?v=<バージョン>`(vocab は `/Tr/vocab/?v=…`、待機画面は `/Tr/home/?v=…`、大回りは `/Tr/oomawari/?v=…`)のリンクを伝える。
