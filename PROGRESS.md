# 鉄板掃除シミュレーター (griddle-clean) PROGRESS
2026-12-19 担当1回目の終了。未公開・未push。
- 開き方: `PORT=8851 node server.mjs` → http://localhost:8851/?seed=7&lang=ja （lang=en/ko）
- 検査: `node verify.mjs` 46件通過（道具9種・水/氷/洗剤/パッド/水切り/布・結果画面・メモリ・3サイズ）。WebKit起動確認 wk.mjs
- 撮影: shot.mjs / peel.mjs / tools.mjs → shots/
残り: 実GPUでのFPS測定（今回はSwiftShaderで約20fps）、実機iPhone、きれいな鉄板の質感（今は灰色で鈍い）、道具モデルの作り込み、横丁登録7か所+ko/ru/zh-tw、ad-check、memo/写真、ideas/griddle-clean.md

## 2026-12-19 担当2回目: 見た目と手触り（金属・削り跡の縁・夜の屋台の光）
- 鉄板の材質（js/scene.js makePlateMaterial）: 削っただけの鉄＝焼き色（ブロンズ・青）・油染み・擦り筋（streak）で albedo と roughness を汚れから引く。寄った時だけ 1mm のヘアライン傷を normal に（fwidth で引きでは省く）。布で磨くと明るく roughness 0.11 前後（鏡にはしない）。汚れ=metal 0/rough 0.9、炭=少し艶＋奥の蛍光灯の点の照り（GLINT）、薄い焦げ=茶色の膜
- 縁: 薄い焦げ・ソース・炭のしきい値を細かいノイズでずらし欠けさせる＋薄く残る茶色の膜（film）。dirt.js の bladeEdge で刃の端ほど膜が残る・刃の欠けで細い筋（なめらかな値ノイズ。平均の落ち量は前と同じに合わせた）
- 光: 映り込み用の環境（buildEnv）を「暗い夜＋暖色の蛍光灯の線＋裸電球の列＋赤白の天幕＋遠くの祭りの明かり」に作り直し。鉄板を奥から斜めに照らす暖色 SpotLight（縦持ちは左から）、半球光を弱く。左右に照らされた赤い天幕と電球の列（InstancedMesh＋Points で描画回数+3）。蒸気を暖色に
- 前後比較: shots/cmp/compare-pc.png・compare-sp.png・compare-3sec.png（撮り方 `TAG=x GPU=1 node cmp.mjs`、寄り・蒸気は zoom.mjs、光の切り分け dbgL.mjs・dbgE.mjs、描画の重さ fps.mjs）
- 検査 verify.mjs 46/46。実GPU(M5)で 60fps 張り付き。1フレームの描画 PC DPR2(2940x1390) 5.5→6〜7.7ms、スマホ相当 DPR1.5 2.0→2.0〜2.3ms、SwiftShader +13%。DPR 上限・影なしは変えていない
- 残り: 炭の割れかけの板（dmg）が布目のような模様に見える所／縦持ちは鉄板の照り返しが横持ちより控えめ／実機 iPhone で色と重さ

## 2026-12-19 公開（担当3回目）
公開済み https://tom3games.com/play/griddle-clean/ ?v=2。横丁登録・ko/ru/zh-tw・memo・写真2枚・ideas/griddle-clean.md 済み。共有に作者追加・タグ #ScrapeItClean。残り: ad-check（メイン）・X動画・実機iPhone

## 2026-12-20 本人の直し3点
- 清掃率を上に出さない（#prog を隠した。中で数えるのはチュートリアルと結果のため残す）。右上に「完了」ボタン（日英韓）。自動では終わらず、押した時に結果へ。本人「みんな思い思いの綺麗を出せばいい」
- 氷を約2.4倍（ICE0=0.085・当たり幅 0.11・水の広がりも大きさに合わせる）
- 音量: 出口に 2.6倍の増幅＋コンプレッサー（音源は 0dB に正規化済みで、鳴らす時の音量が小さかった）
- verify 47/47（完了ボタン・自動で終わらない・汚れていても終われる・氷の大きさを足した）。版 main.js?v=3・data.js?v=3・audio/scene ?v=3

## 2026-12-20 X の下書き（本人「鉄板のやつも動画撮って下書きに入れて」）
- 動画 promo/out/griddle-clean-x-v3-x10mb.mp4（縦1080x1920・44.5秒・7.8MB・-18.6 LUFS・Peak -3.3）。字幕「真っ黒に焦げた鉄板を／ピカピカにした結果」。台本 promo/film.mjs
- 下書きの文: 「真っ黒に焦げた鉄板を、どこまでピカピカにできる⁉︎👇 / URL / #ゲーム制作 #gamedev #indiegame #個人開発」。下書き一覧で 0:44 の動画つきを確認
