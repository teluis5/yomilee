# ちいかわジェット＆特別塗装機 予測ロジック変更履歴 (Logic Changelog)

予測エンジン（`weekly_chiikawa_predictor.mjs` / `chiikawa_analytics_enhancements.mjs` / `weekly_pokemon_predictor.mjs` / `weekly_regional_intl_predictor.mjs` 等）のロジック変更・チューニング履歴とバックテスト検証結果を記録します。

---

## 2026-12-09
### 1. 他76P 9機およびちいかわジェット以外の全特別塗装機のFR24実績を永続DBへ自動蓄積
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_pokemon_predictor.mjs`, `scripts/weekly_jal_predictor.mjs`
- **内容**:
  - `fetchPeer76PFleetSnapshot` で取得した他76P 9機の実績を `ana_b767_flight_history.json` とマスターDBへ自動マージ保存（API負荷ゼロ増で `NH1135` 等の最新スジを自動学習）。
  - ポケモンジェット全5機（`ANA_POKEMON`）および JAL Jubilee Express（`JAL_JUBILEE`）のFR24実績も `data/special_liveries_fleet_history.json` へ毎日自動蓄積（グループCと合わせ全11機＋同型機を完全保存）。

### 2. 当日・翌日の確定76P便における `getAircraftModelPriority` の過去回数バイアスを解消
- **変更ファイル**: `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - `df.is76P || model === '76P'`（単一確定の76P便）は `modelSource` ラベルに関わらず一律フラット `3.8` で評価するよう修正。
  - `NH38`（`activeDays>=10` で `4.2`）と `NH1135`（`activeDays=2` で `2.1`）のように、同じ当日76P確定便同士で過去の総出現回数による2倍のスコア差が付くバグを解消（Day 2以降の複数機種併記枠は従来通り `activeDays` フィルタを維持）。

---

## 2026-12-08
### 過去実績ありスジの羽田30分折返し許容＆出口表記時・夕方の沖止めペナルティ緩和
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - 羽田第2ターミナルの到着口表記（`1,2,3` / `4,5,6`）にはランプバス到着（沖止め）も含まれるため、到着口表記のみのときは出発側 `500番台（沖止め）` への移動を `0.12 → 0.82` へ緩和。
  - 夕方18:30以降の便（地方泊送り込み等）については、沖止め（509番等）発でもペナルティをほぼ掛けない（`0.95`）。
  - `NH682(18:45着) ➔ NH669(19:15発)` のように定刻30分折返しでも過去実績があるスジ（`tr > 0`）は、羽田でも最低折返し `30分` まで許容するように修正。

---

## 2026-12-07
### -1. 他特別塗装機（JAL・ポケモン赤・ロコン・BC1/BC2・ナッシー）のSNS一時非公開化＆予測精度3施策一括適用
- **変更ファイル**: `5_script/run_chiikawa_daily_pipeline.ps1`, `scripts/weekly_jal_predictor.mjs`, `scripts/weekly_regional_intl_predictor.mjs`, `scripts/weekly_pokemon_predictor.mjs`
- **内容**:
  - 精度検証期間中、ちいかわジェット以外の特別塗装機SNS自動投稿（`post_special_liveries_sns.py` / `post_pokemon_threads.py`）を一時停止（裏側の予想更新・スナップショット・自動採点は継続）。
  - JAL・グループC（ロコン・BC1/BC2・ナッシー）へ「Plan A〜C第1便重複禁止＋3便以上優先＋温度スケーリング `α=0.80`」を適用。
  - グループCの同型機フリート（AIRDO / SKY / SNA）を拡充し、永続学習DB（`data/special_liveries_fleet_history.json`）へ毎日蓄積する仕組みを導入。
  - ポケモン赤・JAL・グループCすべてに「前夜着便➔翌朝初便の直接相関」「夜間インターバル倍率（9h未満0.72〜11h以上1.08）」「出現回数バイアス対数圧縮」を横展開。

### 0. 非767確定便（73H/78P等）の翌日ダイヤ混入バグを修正
- **変更ファイル**: `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - `dayFlights` 抽出条件を `!f.isCancelled && (f.is767 || f.is76P || !f.model)` へ厳格化し、ODPT時刻表上で明確に他機種（例：`NH85` の `73H`）と指定されている便が過去実績経由で予想に混入するバグを根絶。

### 1. 羽田朝一便の出現回数バイアス圧縮・夜間インターバル倍率・通常日peerMult適用修正
- **変更ファイル**: `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - 羽田朝一便の単純出現回数ボーナスについて、**ODPTで76P確定済み（`hasRealtime76P`）の場合は完全廃止（フラット評価）**、未確定日（2日後以降）のみ対数圧縮へ変更し、`NH661` へ不自然に偏るバイアスを解消。
  - 羽田泊の夜間インターバル実測分布（全63件：9h未満 3.2% / 9〜10h 6.3% / 10〜11h 9.5% / 11h以上 81.0%）に基づき、空き時間によるソフト倍率（`0.72 / 0.85 / 0.96 / 1.08`）を導入。
  - `peerCompetitionMultipliers` が `isIdleResumeDay` ブロック内に閉じていたバグを修正し、通常運航日の羽田泊・地方泊でもビームサーチへ確実に反映。

### 2. ベイズ信頼度平滑化＆直近実績の時間減衰（半減期21日）を導入
- **コミット**: `ff1e0731`
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - 二部マッチング `edgeWeight` にベイズ信頼度 `reliability = tr / (tr + 2.0)` を導入し、「1/1（偶然）」より「12/15（鉄板スジ）」を高く評価。
  - 1次・2次マルコフ遷移の学習カウントに時間減衰（半減期21日・下限 `0.35`）を導入し、直近の運用変化へ追従。
- **検証結果**: 冬ダイヤ羽田折返し121件のウォークフォワード検証で Top 1 `90.91%` / Top 3 `97.52%` を維持。

---

## 2026-12-06
### 1. 「過去の筋（遷移実績）＞折返し時間」の重み付け調整
- **コミット**: `9574df52`
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - 過去実績があるスジ（`tr > 0`）の羽田折返し上限を `130分 → 185分` へ拡張（実績ゼロは `125分` 上限＆重み `0.6 → 0.25` へ抑制）。
  - `evaluateHndTurnaroundScore` の極端な時間倍率差（`1.55 vs 0.14`）を緩和（`1.25 vs 0.42`）し、`NH254 → NH267` 等の長めインターバル実スジを許容。
- **検証結果**: 冬ダイヤ羽田折返し121件のウォークフォワード検証で Top 1 **`90.1% → 90.9%`**（+0.8pt）に改善。

### 2. 日中の羽田ゲート動線フィルタを強化（サテライト・沖止め・反対ピア跨ぎの抑制）
- **コミット**: `47b2d035`
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`
- **内容**:
  - `resolveHndArea` を新設し、サテライト（46〜48番）・北ピア（49〜62番）・南ピア（63〜75番）・沖止め（500番台）を分離。
  - 日中の短時間折返し（35〜105分）で、沖止め⇄本館（`0.12`）、サテライト⇄南ピア（`0.18`）／北ピア（`0.35`）、北⇄南（`0.45`）を強く抑制。二部マッチングにも連動。

### 3. ポケモンジェット予測（`78P / 738`）のPlan A〜C第1便多様化＆確率較正
- **コミット**: `a0d409d8`
- **変更ファイル**: `scripts/weekly_pokemon_predictor.mjs`
- **内容**:
  - 同一朝一便がPlan AとBを独占する現象を解消（原則として異なる第1便から上位3プランを選出）。
  - 温度スケーリング `α=0.80` で過集中を緩和。

### 4. 充当見込み速報 ➔ 充当確定速報の2段階配信＆逆順防止ガード
- **変更ファイル**: `5_script/chiikawa_today_monitor.py`
- **内容**:
  - 見込み速報（`PIER_EST_{便名}_{日付}`）と確定速報（`ASSIGNED_{便名}_{日付}`）の既読キーを分離し、見込み速報のあとも確定速報を配信。
  - すでに確定速報を配信済みの便には後から見込み速報を出さない逆順防止ガードを追加。

### 5. 全国内特別塗装機のスナップショット保存＆自動採点化
- **コミット**: `7c1f5e10`
- **変更ファイル**: `scripts/weekly_regional_intl_predictor.mjs`, `scripts/evaluate_special_liveries.mjs`, `scripts/build_special_liveries_summary.mjs`
- **内容**:
  - ロコン・ピカチュウBC1/BC2・ナッシーの翌日予想を `regional_prediction_snapshots.json` へ自動保存。
  - ちいかわジェット以外の国内6機をFR24実運航と自動突合・採点する `evaluate_special_liveries.mjs` を実装。

### 6. 当日リアルタイム予想の精度向上（他76P消去法の着陸直後発動・ブレ防止ガード・固定スジ回避強化）
- **コミット**: `a247e1c7`, `ac40f13a`
- **変更ファイル**: `scripts/weekly_chiikawa_predictor.mjs`, `scripts/chiikawa_analytics_enhancements.mjs`
- **内容**:
  - 羽田および競合76P便が2便以上ある地方空港への着陸直後に、他76P 9機の当日実績（15分キャッシュ共用）を取得して `assignedOtherMap` を即座に補強。
  - 前夜プランAと矛盾・15分以上の大幅遅延・他機体除外・シップチェンジがない場合は、軽微な差による不要な予想ブレを抑止。
  - 二部マッチングで他機体占有スジの減衰を `0.75 → 0.48` へ強化。

---

## 2026-12-03
### 地方泊での他76P棲み分け（連続地方泊×平日/土日クロスルール）を追加
- **コミット**: `5b408a2a`
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_chiikawa_predictor.mjs`
- **内容**:
  - 地方2機同時泊（主に中部NGO）で、自機・相方76P双方が新規到着か連続泊か、および翌朝の平日/土日判定を組み込み、前夜着便からの接続・棲み分け倍率を適用（実測：平日×新規到着は定石68.8%、連続泊・土日は入替60〜77%）。
  - 就航前の特別塗装機（`serviceStart` が未来日）をSNS自動投稿から除外（`5_script/post_special_liveries_sns.py`）。

---

## 2026-12-02
### 通常運航日への他76Pフリート需給連動＆実測ベースの同一朝一便慣性導入
- **コミット**: `b13a4306`
- **変更ファイル**: `scripts/chiikawa_analytics_enhancements.mjs`, `scripts/weekly_chiikawa_predictor.mjs`, `src/pages/site/chiikawajet/index.astro`
- **内容**:
  - 休止日限定だった他76P 9機のリアルタイム取得・需給分析を通常運航日にも拡張（羽田泊計 vs 明朝羽田発76P枠でおやすみ・駐機場待機リスクを判定）。
  - 過去運行データ（羽田朝発80サンプル）から同一朝一便の再出現比 `1.503` を算出し、実データ駆動の穏当な慣性倍率（`repeatMultiplier`）を導入。
  - 遅延・機材変更（11/24・11/25）を除外したクリーン33日間のバックテストで、温度スケーリング `α=0.80〜0.85` によるBrier Score改善を確認。
