// 体験版と製品版の違いはここだけ。体験版のビルドには、有料の章が含まれない。
import { ADVANCED_STAGES } from '../virus/stages/advanced';
import { BASIC_STAGES } from '../virus/stages/basic';
import { HARD_STAGES } from '../virus/stages/hard';
import type { Stage } from '../virus/types';

export const FULL_EDITION = import.meta.env.VITE_GHOST_FULL === '1';
export const TOTAL_CHAPTERS = 14;
export const CHAPTERS: Stage[] = FULL_EDITION ? [...BASIC_STAGES, ...ADVANCED_STAGES, ...HARD_STAGES] : BASIC_STAGES;
/** 製品版の購入ページ。未設定の間は「準備中」と表示する */
export const BUY_URL: string = import.meta.env.VITE_GHOST_BUY_URL ?? '';
