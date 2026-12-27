// 画面全体で共有する状態。
import { loadProfile, saveProfile, type Profile } from '../base/profile';
import { type Custom } from '../maker/custom';
import { type Link } from '../online/peer';
import { type Lobby } from '../ui/home';
import { type HeistView } from '../ui/heist';
import { type View } from '../views';

export type Screen =
  | { name: 'home'; notice: string }
  | { name: 'base' }
  | { name: 'maker'; notice: string }
  | { name: 'heist'; heist: HeistView }
  | { name: 'lobby'; lobby: Lobby }
  | { name: 'game'; view: View };

export const ctx = {
  screen: { name: 'home', notice: '' } as Screen,
  link: null as Link | null,
  /** 接続をやり直した後に、古い接続の通知を無視する */
  session: 0,
  profile: loadProfile(),
  /** 読み込みは draft.ts で行う */
  draft: null as unknown as Custom,
};

export function updateProfile(next: Profile): void {
  ctx.profile = next;
  saveProfile(next);
}
