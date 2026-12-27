import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { APP_NAME } from '@/lib/game/constants';
import './globals.css';

export const metadata: Metadata = {
  title: `${APP_NAME}｜嘘を重ねて切り抜けろ`,
  description: '絶望的な失敗の直後から始まる、3〜5ターンの言い訳シミュレーションゲーム。',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f4efe6' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body className="antialiased">{children}</body>
    </html>
  );
}
