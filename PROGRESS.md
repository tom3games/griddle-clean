# 鉄板掃除シミュレーター (griddle-clean) PROGRESS
2026-12-19 担当1回目の終了。未公開・未push。
- 開き方: `PORT=8851 node server.mjs` → http://localhost:8851/?seed=7&lang=ja （lang=en/ko）
- 検査: `node verify.mjs` 46件通過（道具9種・水/氷/洗剤/パッド/水切り/布・結果画面・メモリ・3サイズ）。WebKit起動確認 wk.mjs
- 撮影: shot.mjs / peel.mjs / tools.mjs → shots/
残り: 実GPUでのFPS測定（今回はSwiftShaderで約20fps）、実機iPhone、きれいな鉄板の質感（今は灰色で鈍い）、道具モデルの作り込み、横丁登録7か所+ko/ru/zh-tw、ad-check、memo/写真、ideas/griddle-clean.md
