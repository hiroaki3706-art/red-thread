// 画面から見た「保存先」。端末内（local）でも、サーバー（remote）でも同じ形で使う。
import type { Action, Army, Building, UnitLevels } from '../game/battle';
import type { Command, Outcome, Player, Target } from '../game/rules';

export interface Raid { id: string; target: Target; levels: UnitLevels; army: Army }

/** 自分の守りが攻撃された記録。守りと操作を残すので、そのまま再生できる */
export interface DefenseRecord {
  id: string;
  at: number;
  attacker: string;
  base: Building[];
  levels: UnitLevels;
  army: Army;
  actions: Action[];
  outcome: Outcome;
}

export interface Rank { place: number; name: string; trophies: number; me: boolean }

export interface Backend {
  /** 他の人と対戦できる（公開ランキングがある） */
  online: boolean;
  me(): Promise<Player>;
  command(command: Command): Promise<{ player: Player; error: string }>;
  targets(): Promise<Target[]>;
  startRaid(targetId: string): Promise<Raid>;
  finishRaid(raidId: string, actions: Action[]): Promise<{ player: Player; outcome: Outcome }>;
  defenses(): Promise<DefenseRecord[]>;
  ranking(): Promise<Rank[]>;
}
