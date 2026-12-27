const PAGE_URL = 'https://hiroaki3706-art.github.io/red-thread/virus/#daily';

export interface DailyScore {
  number: number;
  turns: number;
  par: number;
  hints: number;
  reboots: number;
  fails: number;
  streak: number;
  peeked: boolean;
}

export function dailyText(s: DailyScore): string {
  const grade = s.peeked ? '📖' : s.fails === 0 && s.hints === 0 && s.turns <= s.par ? '🟩🟩🟩' : s.hints === 0 ? '🟩🟩🟨' : '🟩🟨🟨';
  return `ウイルス追放｜本日の感染 #${s.number}\n${grade}\n手数 ${s.turns}（目安 ${s.par}）／再起動 ${s.reboots}／ヒント ${s.hints}／失敗 ${s.fails}\n連続 ${s.streak}日\n${PAGE_URL}`;
}

/** 共有メニューがあれば開き、なければコピーする。結果を知らせる文を返す */
export async function share(text: string): Promise<string> {
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return '共有しました';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return '';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'コピーしました。SNSに貼り付けてください';
  } catch {
    window.prompt('コピーできませんでした。下の文を選んでコピーしてください', text);
    return '';
  }
}
