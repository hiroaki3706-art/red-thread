/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 共有文と挑戦状に載せる公開URL（未指定ならGitHub Pages） */
  readonly VITE_PLAY_URL?: string;
  /** 支援ページのURL（未指定なら支援ボタンを出さない） */
  readonly VITE_SUPPORT_URL?: string;
  /** 匿名集計イベントの送り先URL（未指定なら送信しない） */
  readonly VITE_METRICS_URL?: string;
  /** GHOST PROCESS 製品版の購入URL */
  readonly VITE_GHOST_BUY_URL?: string;
  /** GHOST PROCESS 製品版ビルドフラグ */
  readonly VITE_GHOST_FULL?: string;
  /** ZERO DAY OPS 対人戦APIのURL */
  readonly VITE_FORTRESS_API?: string;
}
