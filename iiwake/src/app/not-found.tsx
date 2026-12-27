import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-bold">このページはありません</h1>
      <p className="mt-2 text-sm">URLが変わったか、入力に間違いがあります。</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-6 py-3 font-bold text-white">ステージを選ぶ</Link>
    </main>
  );
}
