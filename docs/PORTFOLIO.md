# ポートフォリオ掲載情報

## 基本情報

| 項目 | 内容 |
| --- | --- |
| 作品名 | 勤怠管理システム |
| カテゴリ | 業務システム |
| サブカテゴリ | 勤怠・人事 |
| 形式 | レスポンシブWebアプリ / フロントエンドDemo Mode |
| 公開URL | <https://attendance-management-system.kinjo653222.chatgpt.site> |
| GitHub URL | <https://github.com/shunsoco-stack/time-attendance-system> |

## 一覧カード向け説明

社員の打刻、勤怠確認、修正・休暇申請、管理者承認、月次提出・締めまでを一つの業務フローとして体験できる勤怠管理システムです。

## 詳細ページ向け説明

「勤怠管理システム」は、出退勤ボタンだけのサンプルではなく、社員と管理者の実務がつながる状態遷移を重視したポートフォリオ作品です。一般社員は出勤・複数休憩・退勤を記録し、カレンダーと月間一覧で打刻漏れや実働時間を確認できます。打刻忘れは元データを保持したまま修正希望と理由を申請し、管理者は変更前後を比較して承認・却下できます。

月末には、社員の月次提出、管理者の承認、締め、理由付き締め解除までを実装。申請・承認・打刻修正・月次処理は変更前後のデータを含む操作履歴へ残します。デモは登録不要で一般社員と管理者を切り替えられ、データはブラウザ内だけに保存されます。

> 残業・遅刻・早退は勤怠データ上の候補です。法令適合や法定時間外労働の完全な判定を保証するものではありません。また、現状は `localStorage` を使用するフロントエンドデモであり、本番用認証・データベースは未実装です。

## 解決しようとした課題

- 打刻、勤怠確認、申請、承認、月次締めが別々の画面・仕組みに分断されやすい
- 打刻修正時に、元データと変更後データ、理由、承認者が追跡しにくい
- 月次締め前の未解決打刻や未承認申請を見落としやすい
- 従業員向けの素早い打刻操作と、管理者向けの密度が高い一覧を同じシステムで両立しにくい

## 実装機能

### 一般社員

- 現在時刻、勤務状態、月間実働、残業候補、有給残、申請状況のDashboard
- 出勤、休憩開始・終了、退勤と二重打刻防止
- 複数回休憩に対応した勤怠レコード
- 前日未完了レコードへ継続する日跨ぎ打刻
- 月間カレンダーと検索・期間絞り込み付き勤怠一覧
- 元データと変更後時刻を分けて記録する勤怠修正申請
- 有給休暇、半休、欠勤、特別休暇、その他申請
- 打刻漏れを解消してから行う月次提出

### 管理者

- 出勤者、未出勤、休暇、打刻漏れ、未承認申請、残業候補、部署別状況のDashboard
- 遅刻・早退候補の分単位表示、管理者による最終状態の確定、月次ロック
- 変更前後のスナップショットを比較する承認画面
- 勤怠修正、休暇、その他申請の承認・却下
- 社員別の月次承認、締め、理由付き締め解除
- 月次勤怠のBOM付きCSV出力
- 従業員の追加・編集、部署の追加・編集、勤務パターンの追加・編集
- 付与日、付与、取得、残日数を0.5日単位で扱う有給管理
- 操作者、日時、対象、変更前後を表示するAudit Log

### 共通設計

- 一般社員、部門管理者、管理者、人事、システム管理者へ拡張可能な権限モデル
- 順序付き `approvalSteps` による多段承認対応のデータ構造
- 実働・残業候補・遅刻候補・早退候補の日跨ぎ対応計算
- 出勤時点の勤務パターンを勤怠へ保存し、後の設定変更から月次集計を分離するスナップショット
- 打刻漏れ、休憩終了漏れ、範囲外・重複休憩の検出
- Desktop / Tablet / SmartphoneのレスポンシブUI
- Keyboard、Focus、Form label、aria、Error message、Reduced Motionへの配慮
- Clock + Employee + Checkを統合した専用SVGアイコン

## 使用技術

- Next.js 16.3 / App Router / Static Export
- React 19.2
- TypeScript 5.9
- CSS Custom PropertiesによるUIトークンとレスポンシブ設計
- Lucide React
- Vitest / jsdom
- Web Storage API (`localStorage`)
- Browser Blob APIによるCSV出力
- Vinext / Vite / OpenAI Sitesによる公開用buildとホスティング

## 技術・設計の見どころ

### 1. 打刻を状態機械として表現

`clock_in → working → break_start → on_break → break_end → working → clock_out → completed` の状態を明示し、二重打刻、開始していない休憩の終了、休憩中の退勤、完了後の打刻を拒否します。打刻イベントと集約済み勤怠の両方を保持するため、画面表示と監査の責務を分けやすい構造です。

### 2. 決定論的な時間計算

拘束時間から完了済み休憩を差し引き、分単位で実働を計算します。複数休憩、重複区間のマージ、出退勤範囲へのクリップ、未完了データの `null` 扱い、翌日終業の勤務パターンをテストしています。新規勤怠は出勤時点の勤務パターンを保存し、月次集計とCSVもそのスナップショットを優先します。

### 3. 元データを失わない承認フロー

修正申請は `original` と `proposed` の2つのスナップショットを保存します。管理者画面では差分を横並びで確認し、承認後の勤怠反映も別のAudit Logとして残すため、「誰が、いつ、どの申請を根拠に変更したか」を追跡できます。

### 4. 月次締めを業務状態として実装

未提出、提出済み、承認済み、締め済み、締め解除の状態を持ち、操作順序を制約します。締め解除では理由、実行者、日時、改訂番号を記録し、社員の再提出へつなげます。

### 5. 毎日使う業務画面としてのデザイン

Apple Design Skillの「目的、予測可能性、即時フィードバック、情報階層、抑制されたモーション」を業務UIへ翻訳しました。社員のスマートフォン打刻と、管理者のDesktop表・比較・集計を別の情報密度で設計し、Reduced Motion、Focus、フォームラベル、Dialogのフォーカス管理にも対応しています。

## 専用アイコン

- メイン: [`public/brand/attendance-icon.svg`](../public/brand/attendance-icon.svg)
- Maskable: [`public/brand/attendance-icon-maskable.svg`](../public/brand/attendance-icon-maskable.svg)
- favicon: [`public/favicon.svg`](../public/favicon.svg)

時計の円形シルエット、従業員、確認済みを示すチェックを一つの形にまとめています。SVGのため、faviconからポートフォリオカードまで拡大縮小できます。

## スクリーンショット候補

掲載前に、公開URLと同じ最終buildで撮影し、個人情報・ブラウザ拡張・開発者ツールが写り込んでいないことを確認してください。

下表の寸法は推奨Viewportではなく、現在保存されているPNGの実ファイル寸法です。

| 優先 | 画面 | 見せたい内容 | 実ファイル寸法 | 現在のファイル |
| --- | --- | --- | --- | --- |
| 0 | Landing | 作品名、業務フロー、Demoへの導線 | 1425 × 990 | [`landing-desktop.jpg`](screenshots/landing-desktop.jpg) |
| 1 | 社員Dashboard + 打刻 | 現在時刻、状態、打刻、KPI、打刻漏れ | 1425 × 990 | [`employee-dashboard-desktop.jpg`](screenshots/employee-dashboard-desktop.jpg) |
| 2 | 勤怠Calendar | 月間の出退勤、休憩、実働、状態 | 1425 × 990 | [`attendance-calendar-desktop.jpg`](screenshots/attendance-calendar-desktop.jpg) |
| 3 | 月間勤怠 | 表、検索、期間絞り込み、残業候補 | 1425 × 990 | [`monthly-attendance-desktop.jpg`](screenshots/monthly-attendance-desktop.jpg) |
| 4 | 修正申請 | 元データ、修正後時刻、理由フォーム | 1440 × 1000 | [`correction-request-desktop.jpg`](screenshots/correction-request-desktop.jpg) |
| 5 | 管理者Dashboard | 管理者向けKPIと部署別状況 | 1425 × 990 | [`admin-dashboard-desktop.jpg`](screenshots/admin-dashboard-desktop.jpg) |
| 6 | 承認画面 | 元データと変更後データの比較 | 1425 × 990 | [`approval-comparison-desktop.jpg`](screenshots/approval-comparison-desktop.jpg) |
| 7 | 月次締め | 社員別集計、状態、締め操作 | 1425 × 990 | [`monthly-closing-desktop.jpg`](screenshots/monthly-closing-desktop.jpg) |
| 8 | Mobile | 親指で使いやすい打刻、下部ナビ | 375 × 812 | [`mobile-employee-dashboard.jpg`](screenshots/mobile-employee-dashboard.jpg) |

### 掲載時の推奨構成

1. Landingまたは社員Dashboardをカード画像にする
2. 詳細ページの先頭で社員Dashboardを見せる
3. Calendar → 修正申請 → 承認 → 月次締めの順に並べ、業務がつながることを示す
4. 最後にMobileを配置し、現場打刻と管理業務の両方に対応することを示す

## 掲載時に必ず明記する制約

- 現在は `localStorage` を使うDemo Mode
- Firebase、バックエンド、実認証は未実装
- 一般社員と管理者の切り替えはデモ用
- 法的な残業・有給付与計算を保証しない
- 多段承認はモデル上拡張可能だが、Demo UIは1段階
- 公開URL、GitHub URL、スクリーンショットは実在を確認できたものだけ掲載

原仕様に書かれていても、完成した実アプリ、README、テスト、スクリーンショットで確認できない機能は掲載しないでください。
