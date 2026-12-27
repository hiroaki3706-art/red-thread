import type { VFile } from '../types';

export const SYS = 'C:\\Windows\\System32';
export const TEMP = 'C:\\Users\\night\\AppData\\Temp';
export const APPDATA = 'C:\\Users\\night\\AppData\\Roaming';
export const DOCS = 'C:\\Users\\night\\Documents';
export const MS = 'Microsoft Windows';
export const NONE = '署名なし';

export const file = (
  id: string, folder: string, name: string, kind: VFile['kind'], signer: string, created: string, size: string,
  extra: Partial<VFile> = {},
): VFile => ({ id, folder, name, kind, signer, created, size, hash: '—', ...extra });

export const memo = (id: string, name: string, content: string): VFile =>
  file(id, DOCS, name, 'data', '—', '12/20 18:00', '1 KB', { content });

export const explorer = (): VFile =>
  file('explorer', 'C:\\Windows', 'explorer.exe', 'system', MS, '03/12 09:00', '5,120 KB', { hash: '7A1F' });

export const script = (lines: string): string =>
  `［自動命令ファイル。copy は「左を右へ複製」、start は「起動」、' や rem の行はメモ］\n\n${lines}`;

/** ハッシュ一覧。第4章以降で使う */
export const hashList = (): VFile =>
  memo('list', '正規ファイル一覧.txt',
    '名前 / 置き場所 / ハッシュ\nexplorer.exe   C:\\Windows  7A1F\nlsass.exe      System32    C409\ndllhost.exe    System32    2D77\nconhost.exe    System32    84BE\nRuntimeBroker.exe System32 61C0\nwuauclt.exe    System32    5E22（12/27の更新版）\n\nハッシュは中身の指紋だ。署名の表示は騙せても、これは騙せない。');
