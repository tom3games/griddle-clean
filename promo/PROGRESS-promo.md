# X 用プレイ動画 進捗（担当 2026-12-20）
- 台本 promo/film.mjs（実GPU・仮想時計・音は OfflineAudioContext に溜めて書き出し）→ promo/mux.sh <TAG> で mp4
- 道筋の検討 sim.mjs（ゲームだけを回して汚れの層を測る）。lanes の端は x ±1.17・z ±0.84 まで届かせないと端に汚れが残る
- v2: 45.5秒・清掃率95%・全体の流れ OK。残り: 長さを43秒前後に、音の確認、X 用 10MB 以下の写し、投稿文2案
- 完成 v3（2026-12-20）: out/griddle-clean-x-v3.mp4（44.5秒・15.3MB・LUFS -18.6・Peak -3.3dBFS）と out/griddle-clean-x-v3-x10mb.mp4（7.8MB・X 用）。再生成: node promo/film.mjs（TAG=v3）→ promo/mux.sh v3
- 検査: コマ落ち無し（同じコマの連続は 38.3秒以降の静止場面だけ）・errs 0・清掃率95%・横丁 200
- 投稿文2案は報告に書いた。ゲーム本体のファイルは変更なし
