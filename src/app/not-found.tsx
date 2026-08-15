import Link from "next/link";
import Image from "next/image";

export default function NotFound() {
  return (
    <main id="main-content" className="centered-page">
      <Image src="/brand/attendance-icon.svg" alt="" width={56} height={56} />
      <p className="eyebrow">404</p>
      <h1>ページが見つかりません</h1>
      <p>URLをご確認いただくか、トップページへ戻ってください。</p>
      <Link href="/" prefetch={false} className="button button--primary">トップへ戻る</Link>
    </main>
  );
}
