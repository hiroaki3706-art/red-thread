// ひとりで遊ぶときの相手。ランクが上がるほど、手が増えて気づくのも早い。
import { damageOf, linked, type Heist, type Move, type Side } from './engine';
import type { Rank } from './ranks';
import { DISGUISES, LURES } from './world';

export function cpuMove(h: Heist, side: Side, rank: Rank, random: () => number): Move | null {
  return side === 'attacker' ? attack(h, rank.skill, random) : defend(h, rank, random);
}

function attack(h: Heist, skill: number, random: () => number): Move | null {
  if (h.tasks.attacker) return null;
  if (!h.implant?.running) {
    if (h.implant?.autorun) return null;
    if (h.blocked.includes(h.ip)) return { type: 'rotate' };
    const disguise = Math.floor(random() * DISGUISES.length);
    if (h.online && (h.account || (h.passwordLock === 0 && random() < 0.5))) return { type: 'brute', disguise };
    return h.mails.some((m) => m.evil) ? null : { type: 'phish', lure: Math.floor(random() * LURES.length), disguise };
  }
  if (h.blocked.includes(h.ip)) return { type: 'rotate' };
  if (!linked(h) || h.transfer) return null;
  if (!h.scanned) return { type: 'scan' };
  if (skill >= 1 && !h.implant.autorun && random() < 0.5) return { type: 'persist' };
  if (skill >= 2 && !h.admin && random() < 0.12) return { type: 'escalate' };
  if (skill >= 2 && h.admin && !h.account && random() < 0.5) return { type: 'account' };
  if (skill >= 2 && h.admin && h.log.length > 6 && random() < 0.3) return { type: 'wipe' };
  if (skill >= 3 && !h.keylog && h.secrets.some((s) => s.encrypted && s.sent < s.size) && random() < 0.5) return { type: 'keylog' };
  const target = h.secrets.filter((s) => (!s.encrypted || h.keylog) && s.sent < s.size && !(s.decoy && s.checked))
    .sort((a, b) => b.value / b.size - a.value / a.size)[0];
  if (!target) return null;
  if (skill >= 2 && !target.checked && target.value >= 25 && random() < 0.15) return { type: 'peek', id: target.id };
  if (skill >= 2 && !target.packed && target.size >= 40 && random() < 0.3) return { type: 'pack', id: target.id };
  // 初級の相手は、遅い送り方も混ぜるので追いつける
  const quiet = random() < (skill === 0 ? 0.6 : 0.1 + skill * 0.04);
  return { type: 'steal', id: target.id, speed: quiet ? 'stealth' : 'fast' };
}

function defend(h: Heist, rank: Rank, random: () => number): Move | null {
  const { skill, notice } = rank;
  if (!h.online) return { type: 'network' };
  const mail = h.mails.find((m) => m.evil);
  if (mail && mail.age > 6 && random() < 0.08 + skill * 0.07) return { type: 'trash', mail: mail.id };
  const i = h.implant;
  if (i?.found) return { type: 'quarantine' };
  const loud = h.transfer?.speed === 'fast' && h.transfer.seconds >= Math.max(6, notice / 3);
  const noticed = Boolean(i) && (loud || (i?.age ?? 0) >= notice);
  if (i && noticed && random() < 0.55) {
    if (i.autorun && skill >= 1) return { type: 'unrun', name: i.name };
    if (i.running && skill >= 2 && h.blockCooldown === 0 && random() < 0.4) return { type: 'block', ip: h.ip };
    if (i.running) return { type: 'kill', pid: i.pid };
  }
  if (h.account && skill >= 2 && random() < 0.15) return { type: 'deluser', name: 'support_svc' };
  if (h.tasks.defender) return null;
  if (skill >= 1 && h.passwordLock === 0 && h.log.slice(-4).some((l) => l.includes('4625') && !l.includes('社内'))) return { type: 'password' };
  if (skill >= 3 && !h.secrets.some((s) => s.decoy) && random() < 0.15) return { type: 'decoy' };
  const valuable = h.secrets.filter((s) => !s.encrypted && !s.decoy && s.sent < s.size).sort((a, b) => b.value - a.value)[0];
  if (skill >= 1 && valuable && random() < 0.03 + skill * 0.03) return { type: 'encrypt', id: valuable.id };
  return skill >= 2 && damageOf(h) > 15 && random() < 0.2 ? { type: 'antivirus' } : null;
}
