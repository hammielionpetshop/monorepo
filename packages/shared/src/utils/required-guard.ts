/**
 * Penjaga kotak wajib — satu aturan untuk semua aplikasi (permintaan owner 2026-12-07).
 *
 * Bila tombol simpan ditekan padahal ada kotak wajib yang masih kosong:
 * layar digulir ke kotak kosong pertama, kursor masuk ke kotak itu, semua kotak
 * kosong diberi bingkai merah (baris tabelnya juga), dan pesan muncul di dekat kotak.
 * Tanda merah hilang sendiri begitu kotak diisi.
 *
 * Cara memakai di layar:
 * - Kotak wajib: atribut `required` (boleh ditambah `minLength`). Untuk pilihan buatan
 *   sendiri (bukan input/select/textarea): `data-required` + `data-filled="true|false"`.
 * - Pesan khusus (opsional): `data-required-message="Pilih cabang dulu"`.
 * - Tombol simpan: `type="submit"` di dalam `<form>`, atau atribut `data-check-required`
 *   pada tombol biasa. Jangan mematikan tombol (`disabled`) hanya karena kotak kosong.
 * - Cakupan pemeriksaan: `[data-required-scope]` terdekat, lalu `<form>`, lalu jendela
 *   (`<dialog>` / `[role=dialog]`). Tanpa semua itu, seluruh halaman.
 *
 * Kode ini DOM murni (tanpa React) supaya bisa dipasang sekali di akar tiap aplikasi.
 */

export const REQUIRED_SELECTOR = 'input[required], select[required], textarea[required], [data-required]';
const SAVE_BUTTON_SELECTOR = 'button, input[type="submit"], [role="button"]';
const STYLE_ID = 'required-guard-style';
const BUBBLE_ID = 'required-guard-bubble';

export type RequiredLike = {
  tagName: string;
  type?: string;
  value?: string;
  checked?: boolean;
  files?: { length: number } | null;
  minLength?: number;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
};

function minLengthOf(el: RequiredLike): number {
  const fromData = Number(el.getAttribute('data-min-length') ?? '');
  if (Number.isFinite(fromData) && fromData > 0) return fromData;
  return typeof el.minLength === 'number' && el.minLength > 0 ? el.minLength : 0;
}

/** Pesan yang ditampilkan bila kotak wajib ini belum benar, atau null bila sudah terisi. */
export function missingMessage(el: RequiredLike, radioGroupChecked?: boolean): string | null {
  const custom = el.getAttribute('data-required-message');
  const tag = el.tagName.toUpperCase();
  const isControl = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
  if (!isControl) {
    return el.getAttribute('data-filled') === 'true' ? null : custom ?? 'Wajib dipilih.';
  }
  const type = (el.type ?? '').toLowerCase();
  if (type === 'checkbox') return el.checked ? null : custom ?? 'Wajib dicentang.';
  if (type === 'radio') return radioGroupChecked ? null : custom ?? 'Wajib dipilih.';
  if (type === 'file') return el.files && el.files.length > 0 ? null : custom ?? 'Wajib diisi.';
  const value = (el.value ?? '').trim();
  if (!value) return custom ?? (tag === 'SELECT' ? 'Wajib dipilih.' : 'Wajib diisi.');
  const min = minLengthOf(el);
  if (min > 0 && value.length < min) return custom ?? `Minimal ${min} huruf (sekarang ${value.length}).`;
  return null;
}

function isVisible(el: Element): boolean {
  if ((el as HTMLInputElement).type === 'hidden') return false;
  return el.getClientRects().length > 0;
}

function isActive(el: Element): boolean {
  if ((el as HTMLInputElement).disabled) return false;
  if (el.closest('fieldset[disabled]')) return false;
  return isVisible(el);
}

function radioChecked(el: Element): boolean {
  const input = el as HTMLInputElement;
  if (input.type !== 'radio' || !input.name) return input.checked;
  const root = input.form ?? input.ownerDocument;
  return Array.from(root.querySelectorAll<HTMLInputElement>(`input[type="radio"]`)).some(
    (r) => r.name === input.name && r.checked,
  );
}

function messageFor(el: Element): string | null {
  return missingMessage(el as unknown as RequiredLike, radioChecked(el));
}

function scopeOf(button: Element): ParentNode {
  const target = button.getAttribute('data-check-required');
  if (target && target !== 'true' && target !== '') {
    const found = button.ownerDocument.querySelector(target);
    if (found) return found;
  }
  const form = (button as HTMLButtonElement).form;
  return (
    button.closest('[data-required-scope]') ??
    form ??
    button.closest('form') ??
    button.closest('dialog, [role="dialog"], [role="alertdialog"]') ??
    button.ownerDocument
  );
}

/** Semua kotak wajib yang belum benar di dalam cakupan, urut sesuai urutan di layar. */
export function findMissing(scope: ParentNode): Array<{ el: HTMLElement; message: string }> {
  const out: Array<{ el: HTMLElement; message: string }> = [];
  for (const el of Array.from(scope.querySelectorAll<HTMLElement>(REQUIRED_SELECTOR))) {
    if (!isActive(el)) continue;
    const message = messageFor(el);
    if (message) out.push({ el, message });
  }
  return out;
}

function ensureStyle(doc: Document) {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
[data-missing="true"]{border-color:#dc2626!important;outline:2px solid #dc2626!important;outline-offset:1px;box-shadow:0 0 0 4px rgba(220,38,38,.18)!important}
tr[data-missing-row="true"]{outline:2px solid #dc2626;outline-offset:-2px}
tr[data-missing-row="true"]>td{background-color:rgba(220,38,38,.08)!important}
#${BUBBLE_ID}{position:fixed;z-index:2147483000;max-width:min(320px,90vw);background:#dc2626;color:#fff;font:600 12px/1.35 system-ui,sans-serif;padding:4px 10px;border-radius:6px;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.2)}
#${BUBBLE_ID}::before{content:"";position:absolute;top:-5px;left:14px;border:5px solid transparent;border-top:0;border-bottom-color:#dc2626}
@keyframes required-guard-shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
[data-missing-shake="true"]{animation:required-guard-shake .25s ease-in-out 2}
`;
  doc.head.appendChild(style);
}

type GuardState = { bubbleFor: HTMLElement | null; raf: number };

function markRow(el: HTMLElement) {
  const row = el.closest('tr');
  if (row) row.setAttribute('data-missing-row', 'true');
}

function unmarkRowIfClean(el: HTMLElement) {
  const row = el.closest('tr');
  if (row && !row.querySelector('[data-missing="true"]')) row.removeAttribute('data-missing-row');
}

function clearMark(el: HTMLElement, state: GuardState, doc: Document) {
  el.removeAttribute('data-missing');
  el.removeAttribute('data-missing-shake');
  if (el.getAttribute('data-required-guard-aria') === 'set') {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('data-required-guard-aria');
  }
  unmarkRowIfClean(el);
  if (state.bubbleFor === el) hideBubble(state, doc);
}

function hideBubble(state: GuardState, doc: Document) {
  state.bubbleFor = null;
  doc.getElementById(BUBBLE_ID)?.remove();
}

function placeBubble(state: GuardState, doc: Document) {
  const bubble = doc.getElementById(BUBBLE_ID);
  const el = state.bubbleFor;
  if (!bubble || !el) return;
  if (!el.isConnected || !isVisible(el)) return hideBubble(state, doc);
  const r = el.getBoundingClientRect();
  const view = doc.defaultView;
  const height = view?.innerHeight ?? 0;
  bubble.style.display = r.bottom < 0 || r.top > height ? 'none' : 'block';
  bubble.style.top = `${Math.round(r.bottom + 6)}px`;
  bubble.style.left = `${Math.round(Math.max(8, r.left))}px`;
}

function showBubble(el: HTMLElement, message: string, state: GuardState, doc: Document) {
  // Jendela <dialog> modal tampil di lapisan paling atas: pesan harus berada di dalamnya agar terlihat.
  const host = el.closest('dialog') ?? doc.body;
  let bubble = doc.getElementById(BUBBLE_ID);
  if (bubble && bubble.parentElement !== host) {
    bubble.remove();
    bubble = null;
  }
  if (!bubble) {
    bubble = doc.createElement('div');
    bubble.id = BUBBLE_ID;
    bubble.setAttribute('role', 'alert');
    host.appendChild(bubble);
  }
  bubble.textContent = message;
  state.bubbleFor = el;
  placeBubble(state, doc);
}

function highlight(missing: Array<{ el: HTMLElement; message: string }>, state: GuardState, doc: Document) {
  ensureStyle(doc);
  for (const { el } of missing) {
    el.setAttribute('data-missing', 'true');
    if (!el.hasAttribute('aria-invalid')) {
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('data-required-guard-aria', 'set');
    }
    markRow(el);
  }
  const first = missing[0];
  first.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  first.el.removeAttribute('data-missing-shake');
  void first.el.offsetWidth;
  first.el.setAttribute('data-missing-shake', 'true');
  const focusTarget = first.el.matches('input, select, textarea, button, [tabindex]')
    ? first.el
    : first.el.querySelector<HTMLElement>('input, select, textarea, button, [tabindex]');
  try {
    focusTarget?.focus({ preventScroll: true });
  } catch {
    /* elemen tidak bisa difokus — cukup digulir */
  }
  const extra = missing.length > 1 ? ` (${missing.length} kotak wajib belum diisi)` : '';
  showBubble(first.el, first.message + extra, state, doc);
  // Gulir halus selesai belakangan; posisikan ulang pesan beberapa kali.
  const view = doc.defaultView;
  if (view) for (const ms of [120, 300, 600]) view.setTimeout(() => placeBubble(state, doc), ms);
}

/**
 * Pasang penjaga sekali di akar aplikasi. Mengembalikan fungsi pelepas.
 * Aman dipanggil berulang (StrictMode): pemasangan kedua tidak menggandakan pendengar.
 */
export function installRequiredGuard(doc: Document = document): () => void {
  const flag = '__requiredGuardInstalled';
  const holder = doc as unknown as Record<string, number | undefined>;
  holder[flag] = (holder[flag] ?? 0) + 1;
  if (holder[flag]! > 1) {
    return () => {
      holder[flag] = Math.max(0, (holder[flag] ?? 1) - 1);
    };
  }

  const state: GuardState = { bubbleFor: null, raf: 0 };
  const view = doc.defaultView;

  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    const button = target?.closest?.(SAVE_BUTTON_SELECTOR);
    if (!button) return;
    const explicit = button.hasAttribute('data-check-required');
    const isSubmit =
      (button.tagName === 'BUTTON' && ((button as HTMLButtonElement).type ?? 'submit') === 'submit' && !!(button as HTMLButtonElement).form) ||
      (button.tagName === 'INPUT' && (button as HTMLInputElement).type === 'submit');
    if (!explicit && !isSubmit) return;
    if (button.hasAttribute('data-skip-required') || (button as HTMLButtonElement).formNoValidate) return;
    const missing = findMissing(scopeOf(button));
    if (missing.length === 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    highlight(missing, state, doc);
  };

  // Simpan lewat tombol Enter (tanpa klik) — browser menembakkan `invalid` per kotak.
  let pending: HTMLElement[] = [];
  const onInvalid = (event: Event) => {
    const el = event.target as HTMLElement;
    if (!el.matches?.(REQUIRED_SELECTOR) && !(el as HTMLInputElement).validationMessage) return;
    event.preventDefault();
    pending.push(el);
    if (pending.length > 1) return;
    queueMicrotask(() => {
      const list = pending
        .filter((x) => isActive(x))
        .map((x) => ({ el: x, message: messageFor(x) ?? ((x as HTMLInputElement).validationMessage || 'Isian belum benar.') }));
      pending = [];
      if (list.length) highlight(list, state, doc);
    });
  };

  const onInput = (event: Event) => {
    const el = event.target as HTMLElement | null;
    if (!el?.getAttribute) return;
    const marked = el.closest?.('[data-missing="true"]') as HTMLElement | null;
    if (!marked) return;
    if (messageFor(marked) === null) {
      clearMark(marked, state, doc);
      if ((marked as HTMLInputElement).type === 'radio') {
        doc.querySelectorAll<HTMLElement>('input[type="radio"][data-missing="true"]').forEach((r) => {
          if (messageFor(r) === null) clearMark(r, state, doc);
        });
      }
    } else if (state.bubbleFor === marked) {
      showBubble(marked, messageFor(marked)!, state, doc);
    }
  };

  // Pilihan buatan sendiri (data-required) berubah lewat atribut data-filled.
  const observer =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver((records) => {
          for (const rec of records) {
            const el = rec.target as HTMLElement;
            if (el.getAttribute('data-missing') === 'true' && messageFor(el) === null) clearMark(el, state, doc);
          }
        })
      : null;
  observer?.observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-filled', 'disabled'] });

  const onMove = () => {
    if (!state.bubbleFor || state.raf) return;
    state.raf = view?.requestAnimationFrame(() => {
      state.raf = 0;
      placeBubble(state, doc);
    }) ?? 0;
  };

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('invalid', onInvalid, true);
  doc.addEventListener('input', onInput, true);
  doc.addEventListener('change', onInput, true);
  doc.addEventListener('scroll', onMove, true);
  view?.addEventListener('resize', onMove);

  return () => {
    holder[flag] = Math.max(0, (holder[flag] ?? 1) - 1);
    if (holder[flag]! > 0) return;
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('invalid', onInvalid, true);
    doc.removeEventListener('input', onInput, true);
    doc.removeEventListener('change', onInput, true);
    doc.removeEventListener('scroll', onMove, true);
    view?.removeEventListener('resize', onMove);
    observer?.disconnect();
    hideBubble(state, doc);
  };
}
