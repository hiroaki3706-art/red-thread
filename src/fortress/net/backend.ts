// 画面から見た「保存先」。端末内（local）でも、サーバー（remote）でも同じ形で使う。
import type { Action, Defense, Tools } from '../game/battle';
import type { Command, Mode, Outcome, Player, Target } from '../game/rules';

export interface Raid { id: string; target: Target; tools: Tools; seed: number; grade: number; level: number }

/** 自分の守りが攻撃された記録。守りと操作を残すので、そのまま再生できる */
export interface DefenseRecord {
  id: string;
  at: number;
  attacker: string;
  defense: Defense;
  tools: Tools;
  actions: Action[];
  seed: number;
  grade: number;
  level: number;
  outcome: Outcome;
}

export interface Rank { place: number; name: string; rating: number; me: boolean }

export interface Backend {
  /** 他の人と対戦できる（公開ランキングがある） */
  online: boolean;
  me(): Promise<Player>;
  command(command: Command): Promise<{ player: Player; error: string }>;
  targets(mode: Mode): Promise<Target[]>;
  startRaid(targetId: string): Promise<Raid>;
  finishRaid(raidId: string, actions: Action[]): Promise<{ player: Player; outcome: Outcome }>;
  defenses(): Promise<DefenseRecord[]>;
  ranking(): Promise<Rank[]>;
  /** 今週の標的の順位。rating の欄には点を入れる */
  challengeRanking(): Promise<Rank[]>;
}
