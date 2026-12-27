// 自作の問題を、URLに載る短い文字列にする。サーバーは使わない。
export const PART_IDS = ['lone', 'restore', 'pair', 'family', 'fetch', 'infected', 'cloaked'] as const;
export type PartId = (typeof PART_IDS)[number];
export const PART_LABELS: Record<PartId, [string, string]> = {
  lone: ['単独犯', 'ただ居座る1匹'],
  restore: ['復元タスク', '消しても再起動で作り直される'],
  pair: ['二人組', '互いを起こし合う'],
  family: ['親子', '順番を間違えると破壊される'],
  fetch: ['取り寄せ', '通信がある限り戻ってくる'],
  infected: ['乗っ取り', '本物の部品を書き換える'],
  cloaked: ['隠れ身', '一覧に出ないプロセス'],
};

export const MAX_PARTS = 4;
export const MAX_DECOYS = 4;
export const TITLE_MAX = 24;
export const WORDS_MAX = 60;

export interface Design {
  parts: PartId[];
  decoys: number;
  seed: number;
  title: string;
  /** ウイルスの最初の言葉 */
  greeting: string;
  /** 考えている間もウイルスが動くか */
  live: boolean;
}

export function isDesign(value: unknown): value is Design {
  if (typeof value !== 'object' || value === null) return false;
  const d = value as Record<string, unknown>;
  const parts = d.parts;
  return Array.isArray(parts) && parts.length >= 1 && parts.length <= MAX_PARTS
    && new Set(parts).size === parts.length && parts.every((p) => (PART_IDS as readonly string[]).includes(p as string))
    && Number.isInteger(d.decoys) && (d.decoys as number) >= 0 && (d.decoys as number) <= MAX_DECOYS
    && Number.isInteger(d.seed) && typeof d.title === 'string' && d.title.length <= TITLE_MAX
    && typeof d.greeting === 'string' && d.greeting.length <= WORDS_MAX && typeof d.live === 'boolean';
}

export function encodeDesign(design: Design): string {
  const bytes = new TextEncoder().encode(JSON.stringify(design));
  return btoa(String.fromCharCode(...Array.from(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 壊れた・改変されたコードは null */
export function decodeDesign(code: string): Design | null {
  try {
    const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    const value: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
    return isDesign(value) ? value : null;
  } catch {
    return null;
  }
}
