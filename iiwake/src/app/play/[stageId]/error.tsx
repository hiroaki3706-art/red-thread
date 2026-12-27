'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { clearSave } from '@/lib/client/storage';

export default function PlayError() {
  const { stageId } = useParams<{ stageId: string }>();
  const restart = () => {
    clearSave(stageId);
    window.location.reload();
  };

  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-bold">画面を表示できませんでした</h1>
      <p className="mt-2 text-sm">保存していた会話が原因かもしれません。このステージの会話を消して、最初から始めてください。</p>
      <button type="button" onClick={restart} className="mt-6 rounded-full bg-ink px-6 py-3 font-bold text-white">
        最初から始める
      </button>
      <p className="mt-4">
        <Link href="/" className="text-sm underline">ステージ選択へ戻る</Link>
      </p>
    </main>
  );
}
