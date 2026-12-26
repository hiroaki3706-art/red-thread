/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 共有文と挑戦状に載せる公開URL（未指定ならGitHub Pages） */
  readonly VITE_PLAY_URL?: string;
  /** 支援ページのURL（未指定なら支援ボタンを出さない） */
  readonly VITE_SUPPORT_URL?: string;
}
