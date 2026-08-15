import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock3,
  FileCheck2,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
  UsersRound,
} from "lucide-react";

const workflow = [
  { icon: Clock3, title: "打刻", text: "出勤・休憩・退勤を迷わず記録" },
  { icon: CalendarDays, title: "勤怠確認", text: "カレンダーと一覧で漏れを発見" },
  { icon: FileCheck2, title: "申請・承認", text: "元データとの差分を明確に比較" },
  { icon: LockKeyhole, title: "月次締め", text: "提出・承認・締めを履歴ごと管理" },
];

export default function HomePage() {
  return (
    <main id="main-content" className="landing">
      <header className="landing-header">
        <div className="landing-header__inner">
          <Link href="/" prefetch={false} className="brand-link" aria-label="勤怠管理システム トップ">
            <Image src="/brand/attendance-icon.svg" alt="" width={38} height={38} priority />
            <span>勤怠管理システム</span>
          </Link>
          <nav className="landing-nav" aria-label="メインナビゲーション">
            <a href="#features">機能</a>
            <a href="#security">設計</a>
            <Link className="button button--primary button--small" href="/demo" prefetch={false}>
              デモを体験 <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </nav>
        </div>
      </header>

      <section className="hero-section">
        <div className="hero-orb" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow"><BadgeCheck size={16} aria-hidden="true" /> 実務フローを、そのまま体験</p>
          <h1>毎日の勤怠を、<br /><span>確かな月次データへ。</span></h1>
          <p className="hero-lead">
            打刻、修正申請、管理者承認、月次締めまで。
            従業員と管理者の仕事が一つにつながる、企業向け業務システムです。
          </p>
          <div className="hero-actions">
            <Link className="button button--primary button--large" href="/demo" prefetch={false}>
              登録なしでデモを開始 <ArrowRight aria-hidden="true" size={18} />
            </Link>
            <a className="button button--secondary button--large" href="#features">できることを見る</a>
          </div>
          <ul className="hero-checks" aria-label="デモの特長">
            <li><Check aria-hidden="true" /> 社員・管理者を切替</li>
            <li><Check aria-hidden="true" /> ブラウザ内のみで保存</li>
            <li><Check aria-hidden="true" /> スマートフォン対応</li>
          </ul>
        </div>

        <div className="hero-product" aria-label="勤怠管理システムの画面イメージ">
          <div className="product-window">
            <div className="product-window__top" aria-hidden="true">
              <span /><span /><span />
              <div>勤怠管理システム</div>
            </div>
            <div className="product-preview">
              <aside className="preview-sidebar">
                <Image src="/brand/attendance-icon.svg" alt="" width={34} height={34} />
                {["概要", "勤怠", "申請", "月次"].map((item, index) => (
                  <span key={item} className={index === 0 ? "is-active" : ""}>{item}</span>
                ))}
              </aside>
              <div className="preview-main">
                <div className="preview-heading"><span>おはようございます</span><i /></div>
                <div className="preview-stats">
                  <div><small>今月の実働</small><strong>128<em>時間</em></strong></div>
                  <div><small>残業時間</small><strong>6.5<em>時間</em></strong></div>
                  <div><small>有給残</small><strong>12<em>日</em></strong></div>
                </div>
                <div className="preview-grid">
                  <div className="preview-clock-card">
                    <small>現在時刻</small><strong>08:54</strong><span>出勤前</span>
                    <button type="button" tabIndex={-1}>出勤する</button>
                  </div>
                  <div className="preview-list">
                    <b>今週の勤怠</b>
                    {["月  09:02 — 18:11", "火  08:57 — 17:54", "水  09:01 — 18:24"].map((row) => <span key={row}>{row}<i /></span>)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="landing-section">
        <div className="section-heading">
          <p className="eyebrow">End-to-end workflow</p>
          <h2>打刻だけで終わらない、<br />一連の勤怠業務。</h2>
          <p>よく使う操作は近く、判断が必要な情報は丁寧に。毎日使っても疲れない情報設計です。</p>
        </div>
        <div className="workflow-grid">
          {workflow.map(({ icon: Icon, title, text }, index) => (
            <article className="workflow-card" key={title}>
              <span className="workflow-number">0{index + 1}</span>
              <Icon aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="security" className="landing-security">
        <div className="security-copy">
          <p className="eyebrow"><ShieldCheck aria-hidden="true" size={17} /> 安心して判断できる設計</p>
          <h2>権限と履歴を、<br />業務の中心に。</h2>
          <p>一般社員と管理者の操作を分離。締め後の変更を防ぎ、承認・却下・締め解除は変更前後のデータとともに監査ログへ記録します。</p>
          <div className="security-pills">
            <span><UsersRound aria-hidden="true" /> 拡張可能な権限</span>
            <span><LockKeyhole aria-hidden="true" /> 月次ロック</span>
            <span><Smartphone aria-hidden="true" /> どこでも打刻</span>
          </div>
        </div>
        <div className="security-flow" aria-label="月次締めワークフロー">
          {["社員が確認・提出", "管理者が内容を承認", "月次を締めてロック"].map((item, index) => (
            <div key={item}><span>{index + 1}</span><strong>{item}</strong>{index < 2 && <ArrowRight aria-hidden="true" />}</div>
          ))}
        </div>
      </section>

      <section className="landing-cta">
        <Image src="/brand/attendance-icon.svg" alt="" width={64} height={64} />
        <h2>勤怠業務を、最初から最後まで。</h2>
        <p>サンプルデータ入り。アカウント登録なしですぐに操作できます。</p>
        <Link className="button button--primary button--large" href="/demo" prefetch={false}>
          デモを体験する <ArrowRight aria-hidden="true" size={18} />
        </Link>
      </section>

      <footer className="landing-footer">
        <span>© 2026 勤怠管理システム — ポートフォリオ作品</span>
        <span>勤怠データ集計のデモであり、法令適合を保証するものではありません。</span>
      </footer>
    </main>
  );
}
