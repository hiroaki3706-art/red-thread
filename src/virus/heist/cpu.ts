// ひとりで遊ぶときの相手。人が反応できる間隔で、1手ずつ打つ。
import { LEGIT_LINKS, damageOf, linked, type Heist, type Move, type Side } from './engine';

/** 何秒ごとに考えるか */
export const CPU_PACE: Record<Side, number> = { attacker: 2, defender: 10 };

export function cpuMove(h: Heist, side: Side, random: () => number): Move | null {
  return side === 'attacker' ? attack(h, random) : defend(h, random);
}

function attack(h: Heist, random: () => number): Move | null {
  if (h.tasks.attacker) return null;
  if (!h.implant?.running) {
    if (h.implant?.autorun || h.mails.some((m) => m.evil)) return null;
    if (h.blocked.includes(h.ip)) return { type: 'rotate' };
    const disguise = Math.floor(random() * 3);
    if (random() < 0.6 || h.passwordLock > 0) return { type: 'phish', lure: Math.floor(random() * 3), disguise };
    return h.online ? { type: 'brute', disguise } : null;
  }
  if (h.blocked.includes(h.ip)) return { type: 'rotate' };
  if (!linked(h) || h.transfer) return null;
  if (!h.scanned) return { type: 'scan' };
  if (!h.implant.autorun && random() < 0.5) return { type: 'persist' };
  const target = h.secrets.filter((s) => !s.encrypted && s.sent < s.size).sort((a, b) => b.value / b.size - a.value / a.size)[0];
  return target ? { type: 'steal', id: target.id, speed: random() < 0.75 ? 'fast' : 'stealth' } : null;
}

function defend(h: Heist, random: () => number): Move | null {
  if (!h.online) return { type: 'network' };
  const mail = h.mails.find((m) => m.evil);
  if (mail && random() < 0.25) return { type: 'trash', mail: mail.id };
  const i = h.implant;
  const alarmed = Boolean(i?.found) || (h.transfer?.speed === 'fast' && h.transfer.seconds >= 6) || (damageOf(h) > 10 && random() < 0.5);
  if (i?.found) return { type: 'quarantine' };
  if (i?.autorun && alarmed) return { type: 'unrun', name: i.name };
  if (i?.running && alarmed) {
    return random() < 0.5 && h.blockCooldown === 0 && !LEGIT_LINKS.some((l) => l.ip === h.ip)
      ? { type: 'block', ip: h.ip } : { type: 'kill', pid: i.pid };
  }
  if (h.tasks.defender) return null;
  if (h.log.slice(-3).some((l) => l.includes('4625'))) return { type: 'password' };
  const valuable = h.secrets.filter((s) => !s.encrypted && s.sent < s.size).sort((a, b) => b.value - a.value)[0];
  if (random() < 0.2 && valuable) return { type: 'encrypt', id: valuable.id };
  return random() < 0.15 ? { type: 'antivirus' } : null;
}
