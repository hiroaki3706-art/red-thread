export const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const btn = (act: string, id: string, label: string, extra = '') =>
  `<button data-act="${act}" data-id="${id}" ${extra}>${label}</button>`;
