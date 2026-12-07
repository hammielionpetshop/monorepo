import { describe, expect, it } from 'vitest';
import { missingMessage, type RequiredLike } from './required-guard';

function el(props: Partial<RequiredLike> & { attrs?: Record<string, string> }): RequiredLike {
  const attrs = props.attrs ?? {};
  return {
    tagName: props.tagName ?? 'INPUT',
    type: props.type ?? 'text',
    value: props.value,
    checked: props.checked,
    files: props.files,
    minLength: props.minLength ?? -1,
    getAttribute: (name) => attrs[name] ?? null,
    hasAttribute: (name) => name in attrs,
  };
}

describe('missingMessage — kotak wajib', () => {
  it('kotak teks kosong atau hanya spasi dianggap belum diisi', () => {
    expect(missingMessage(el({ value: '' }))).toBe('Wajib diisi.');
    expect(missingMessage(el({ value: '   ' }))).toBe('Wajib diisi.');
    expect(missingMessage(el({ value: 'Budi' }))).toBeNull();
  });

  it('pilihan (select) kosong memakai kata "dipilih"', () => {
    expect(missingMessage(el({ tagName: 'SELECT', type: 'select-one', value: '' }))).toBe('Wajib dipilih.');
    expect(missingMessage(el({ tagName: 'SELECT', type: 'select-one', value: '3' }))).toBeNull();
  });

  it('minLength menyebut jumlah huruf minimal dan sekarang', () => {
    expect(missingMessage(el({ tagName: 'TEXTAREA', type: 'textarea', value: 'abc', minLength: 5 }))).toBe('Minimal 5 huruf (sekarang 3).');
    expect(missingMessage(el({ tagName: 'TEXTAREA', type: 'textarea', value: 'abcde', minLength: 5 }))).toBeNull();
    expect(missingMessage(el({ value: 'ab', attrs: { 'data-min-length': '3' } }))).toBe('Minimal 3 huruf (sekarang 2).');
  });

  it('pesan khusus dari data-required-message dipakai', () => {
    expect(missingMessage(el({ value: '', attrs: { 'data-required-message': 'Isi nama dulu.' } }))).toBe('Isi nama dulu.');
  });

  it('centang, pilihan radio, dan berkas', () => {
    expect(missingMessage(el({ type: 'checkbox', checked: false }))).toBe('Wajib dicentang.');
    expect(missingMessage(el({ type: 'checkbox', checked: true }))).toBeNull();
    expect(missingMessage(el({ type: 'radio' }), false)).toBe('Wajib dipilih.');
    expect(missingMessage(el({ type: 'radio' }), true)).toBeNull();
    expect(missingMessage(el({ type: 'file', files: { length: 0 } }))).toBe('Wajib diisi.');
    expect(missingMessage(el({ type: 'file', files: { length: 1 } }))).toBeNull();
  });

  it('pilihan buatan sendiri memakai data-filled', () => {
    expect(missingMessage(el({ tagName: 'DIV', attrs: { 'data-required': '', 'data-filled': 'false' } }))).toBe('Wajib dipilih.');
    expect(missingMessage(el({ tagName: 'DIV', attrs: { 'data-required': '', 'data-filled': 'true' } }))).toBeNull();
  });
});
