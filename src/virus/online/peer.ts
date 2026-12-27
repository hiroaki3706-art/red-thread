// 2台をブラウザ同士でつなぐ（WebRTC）。相手を見つける仲介だけ PeerJS の公開サーバーを使う。
import type { DataConnection, Peer } from 'peerjs';
import { parseMessage, type Message } from './match';

const PREFIX = 'night-virus-';
const TIMEOUT_MS = 20_000;

export interface Link {
  send(message: Message): void;
  close(): void;
}

export interface LinkEvents {
  onOpen(): void;
  onMessage(message: Message): void;
  /** 原因と次の行動を書いた文 */
  onError(text: string): void;
}

const ERRORS: Record<string, string> = {
  'peer-unavailable': 'その合言葉の部屋が見つかりません。相手の画面の合言葉を確かめて、もう一度入力してください。',
  network: '仲介サーバーにつながりません。通信状態を確かめて、もう一度お試しください。',
  'server-error': '仲介サーバーが混んでいるようです。少し待ってから、もう一度お試しください。',
  'browser-incompatible': 'このブラウザは通信対戦に対応していません。Chrome・Safari・Edge の最新版でお試しください。',
  'unavailable-id': '合言葉が重なりました。もう一度「部屋を作る」を押してください。',
};
const FAILED = 'つながりませんでした。回線（会社や学校のネットワークなど）が直接の通信を止めていることがあります。別の回線でお試しください。';
const LOST = '相手との接続が切れました。ホームに戻って、部屋を作り直してください。';

/** code の部屋を作る（host）か、その部屋に入る */
export async function connect(code: string, host: boolean, events: LinkEvents): Promise<Link> {
  const { Peer: PeerClass } = await import('peerjs');
  const peer: Peer = host ? new PeerClass(PREFIX + code) : new PeerClass();
  let channel: DataConnection | null = null;
  let closed = false;
  let timer = 0;

  const fail = (text: string) => {
    if (closed) return;
    close();
    events.onError(text);
  };
  const close = () => {
    closed = true;
    window.clearTimeout(timer);
    peer.destroy();
  };
  const attach = (conn: DataConnection) => {
    // 2人用。3人目は断る
    if (channel) return conn.close();
    channel = conn;
    conn.on('open', () => {
      window.clearTimeout(timer);
      events.onOpen();
    });
    conn.on('data', (raw) => {
      const message = parseMessage(raw);
      if (message && !closed) events.onMessage(message);
    });
    conn.on('close', () => fail(LOST));
    conn.on('error', () => fail(LOST));
  };

  peer.on('error', (error) => fail(ERRORS[error.type] ?? FAILED));
  if (host) peer.on('connection', attach);
  else {
    peer.on('open', () => attach(peer.connect(PREFIX + code, { reliable: true })));
    timer = window.setTimeout(() => fail(FAILED), TIMEOUT_MS);
  }

  return { send: (message) => { void channel?.send(message); }, close };
}
