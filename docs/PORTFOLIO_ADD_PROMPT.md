# 既存ポートフォリオ掲載用 Codex / Claude Code プロンプト

以下をそのままCodexまたはClaude Codeへ渡し、`{{...}}` を確定情報に置き換えて使用してください。未確定のプレースホルダを公開ページへ残してはいけません。

---

## プロンプト本文

あなたは既存ポートフォリオサイトへ、完成済み作品を正確に追加する実装担当です。次の作品を、既存サイトの構造・デザイン・データ形式に合わせて掲載してください。

### 対象

- 作品ディレクトリ: `{{ATTENDANCE_PROJECT_DIR}}`
- 既存ポートフォリオディレクトリ: `{{PORTFOLIO_PROJECT_DIR}}`
- 作品名: `勤怠管理システム`
- カテゴリ: `業務システム`
- サブカテゴリ: `勤怠・人事`
- 公開URL: `https://attendance-management-system.kinjo653222.chatgpt.site`
- GitHub URL: `https://github.com/shunsoco-stack/time-attendance-system`
- 専用アイコン: `{{ATTENDANCE_PROJECT_DIR}}/public/brand/attendance-icon.svg`
- README: `{{ATTENDANCE_PROJECT_DIR}}/README.md`
- 掲載情報: `{{ATTENDANCE_PROJECT_DIR}}/docs/PORTFOLIO.md`

現時点で確認済みのスクリーンショット（掲載前に内容を再確認すること）:

- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/landing-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/employee-dashboard-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/attendance-calendar-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/monthly-attendance-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/correction-request-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/admin-dashboard-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/approval-comparison-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/monthly-closing-desktop.jpg`
- `{{ATTENDANCE_PROJECT_DIR}}/docs/screenshots/mobile-employee-dashboard.jpg`

### 最重要ルール

1. **元の依頼文や企画仕様だけを根拠に掲載しないこと。** 完成した実アプリ、README、`package.json`、主要な型・ドメインロジック、専用アイコン、実在スクリーンショット、公開URL、GitHub URLを作業開始時点でもう一度確認すること。
2. **未実装機能を掲載しないこと。** 原仕様に存在しても、コード・画面・テストのいずれでも確認できない機能は、説明、タグ、箇条書き、alt、OG文言、構造化データへ含めないこと。
3. **公開URLとGitHub URLを実際に開いて確認すること。** 作品名と内容が「勤怠管理システム」であること、404でないこと、GitHubがこの作品のソースを指すことを確認する。現在のワークスペースにある別作品のremoteを流用しないこと。
4. **スクリーンショットは実在する画像だけを使うこと。** ファイルの存在、解像度、内容、最終UIとの一致を確認する。`{{...}}`、ダミー画像、他作品の画像を掲載しないこと。
5. **技術スタックは実際の依存関係と設定から確認すること。** 現状の中心技術はNext.js、React、TypeScript、CSS、Vitest、Web Storage APIだが、作業時点の `package.json` と実コードを優先すること。
6. **Firebase採用と書かないこと。** Authentication、Firestore、Hosting、Security Rulesへの実接続が確認できない限り、Firebase、クラウドDB、実認証を実装済みとして掲載しないこと。
7. **法令適合を断定しないこと。** 残業、遅刻、早退は勤怠データ上の候補。有給付与や法定時間外労働の完全な計算を保証しない、と説明すること。
8. **Demo Modeの性質を隠さないこと。** データが `localStorage` に保存され、一般社員/管理者切り替えがデモ用であることを、詳細ページの分かる位置に記載すること。
9. **勤務パターンスナップショットを正確に書くこと。** 現行seedと新規打刻は出勤時点の勤務パターンを勤怠へ保存し、集計・CSVで優先する。旧Demo保存値は復元時に社員の割当勤務パターンからスナップショットを補完し、補完不能な保存値は安全にseedへ戻す。実コードを再確認し、過去集計が現在設定へ常時フォールバックすると誤記しないこと。
10. **既存ポートフォリオの規約を尊重すること。** 既存のデータモデル、コンポーネント、画像最適化、カテゴリ表記、並び順、レスポンシブ、アクセシビリティ、lintルールを先に調査し、最小の変更で統合すること。
11. **既存作品を壊さないこと。** 無関係なリファクタリング、依存関係更新、全体デザイン変更を行わないこと。

### 掲載前の監査手順

1. `{{ATTENDANCE_PROJECT_DIR}}/README.md` を最後まで読む。
2. `package.json`、`next.config.ts`、`src/domain/**`、`src/lib/attendance-context.tsx`、社員・管理者画面を確認する。
3. 専用アイコンSVGを開き、Clock + Employee + Checkの実画像であることを確認する。
4. すべての候補スクリーンショットを開き、ファイル名と画面内容を対応付ける。
5. `https://attendance-management-system.kinjo653222.chatgpt.site` で `/` と `/demo/` を確認し、DesktopとMobileで主要画面を操作する。
6. `https://github.com/shunsoco-stack/time-attendance-system` が作品専用リポジトリまたは正しいサブディレクトリを示すことを確認する。
7. 可能なら作品側で `npm run verify` を実行し、結果を記録する。失敗を隠さず、掲載作業と無関係な失敗なら注記する。
8. 監査結果から「実装済み / 一部実装 / 未実装」の一覧を作り、掲載文は「実装済み」だけを基準にする。

### 掲載する内容

最低限、次を既存ポートフォリオの形式へ合わせて追加する。

- 作品名: 勤怠管理システム
- カテゴリ: 業務システム
- サブカテゴリ: 勤怠・人事
- 一覧カード用の短い説明
- 詳細ページ用の説明
- 実装済み機能
- 実際の使用技術
- 技術・設計上の見どころ
- Demo Modeと既知の制約
- 専用アイコン
- 実在スクリーンショット
- 検証済み公開URL
- 検証済みGitHub URL

説明の軸は次とする。ただし、作業時点の実装監査で確認できた項目だけを残す。

- 出勤・休憩・退勤の状態遷移と二重打刻防止
- 勤怠カレンダー、一覧、打刻漏れ検出
- 元データと変更後を保持する勤怠修正申請
- 管理者の承認・却下
- 社員提出 → 管理者承認 → 締め → 締め解除の月次Workflow
- 操作者・日時・対象・変更前後を残すAudit Log
- 決定論的な実働・残業候補計算と日跨ぎ計算
- 出勤時点の勤務パターンを保持するスナップショットと、旧形式レコードの復元時マイグレーション
- ロールと部署スコープを考慮した権限モデル
- 遅刻・早退候補の表示と、月次ロックを守る管理者の最終状態確定
- 付与日・付与・取得・残日数を管理する有給管理
- 従業員、部署、勤務パターンの追加・編集
- 月次CSV出力
- Desktop / Tablet / Smartphone、Keyboard、Focus、Form label、aria、Reduced Motionへの配慮

### スクリーンショットの扱い

- 一覧カードはLandingまたは社員Dashboardのうち、文字が読みやすく主機能が伝わる画像を選ぶ。
- 詳細ページは、社員Dashboard → Calendar/一覧 → 修正申請 → 管理者承認 → 月次締め → Mobileの順を基本とする。
- 各画像へ、画面に本当に写っている内容だけを説明する具体的な日本語altを付ける。
- 画像のアスペクト比を保持し、CLSを避けるためwidth/heightまたは既存サイトの画像コンポーネントを使う。
- 未撮影の枠を空画像やダミーで埋めない。監査時点で実在を確認できた画像だけを掲載する。

### 完了条件

- `{{...}}` のプレースホルダが変更ファイル内に残っていない
- 作品名、カテゴリ、サブカテゴリが指定どおり
- 公開URLとGitHub URLをクリックでき、正しい対象へ遷移する
- 使用した全画像が実在し、最終アプリと一致する
- 元仕様だけに存在する未実装機能を掲載していない
- Firebaseや本番認証を誤って実装済みと書いていない
- Demo Modeと法令計算の制約が明記されている
- 既存作品の表示・リンクを壊していない
- ポートフォリオ側でlint、typecheck、test、production buildを実行し、結果を報告した
- Desktop / Tablet / Smartphoneでカードと詳細ページを確認した
- キーボードフォーカス、画像alt、見出し順、コントラストを確認した

作業完了時は、変更ファイル、掲載した実装機能、使用画像、公開URL、GitHub URL、検証コマンドと結果、残っている制約を簡潔に報告してください。

---

## 使用前チェック

- [ ] `{{ATTENDANCE_PROJECT_DIR}}` を実際の絶対パスへ置換した
- [ ] `{{PORTFOLIO_PROJECT_DIR}}` を実際の絶対パスへ置換した
- [x] 公開URLを `https://attendance-management-system.kinjo653222.chatgpt.site` へ置換した
- [x] GitHub URLを `https://github.com/shunsoco-stack/time-attendance-system` へ置換した
- [ ] 掲載するスクリーンショットのプレースホルダを実在パスへ置換した
- [ ] 不要な未撮影スクリーンショット行を削除した
- [ ] 公開前にプレースホルダ検索を行う準備ができた
