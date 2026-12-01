import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ACCESS_NEEDS_REACH, EMPTY_SUPPORT_CONTACT, cleanBullets, saveSupportContact, validateSupportContact } from './infoCenter';

function stub(results: Record<string, { data: unknown; error: unknown }[]>) {
  const calls: string[] = [];
  const next = (key: string) => (results[key] ?? []).shift() ?? { data: [{ id: 'x' }], error: null };
  const client = {
    from: () => {
      let op = '';
      const b: Record<string, unknown> = {};
      b.update = (p: unknown) => ((op = `update ${JSON.stringify(p)}`), b);
      b.insert = (p: unknown) => ((op = `insert ${JSON.stringify(p)}`), b);
      b.eq = (_c: string, v: string) => ((op += ` #${v}`), b);
      b.select = () => {
        calls.push(op);
        const key = op.startsWith('insert') ? 'insert' : op.startsWith('update {"show_on_access_screen":false}') ? 'untick' : 'update';
        return Promise.resolve(next(key));
      };
      b.then = (res: (v: unknown) => void) => { calls.push(op); res({ data: null, error: null }); };
      return b;
    },
  } as unknown as SupabaseClient;
  return { client, calls };
}

const form = { ...EMPTY_SUPPORT_CONTACT, name: 'Desk', phone: '1', show_on_access_screen: true };
const replacing = { id: 'old', name: 'Old', email: null, phone: '2', avatar_url: null, contact_group: null, display_order: 0, show_on_access_screen: true };

describe('support contacts', () => {
  it('validation: name, and phone or email for the access screen', () => {
    expect(validateSupportContact(EMPTY_SUPPORT_CONTACT).name).toBe('Name is required');
    expect(validateSupportContact({ ...EMPTY_SUPPORT_CONTACT, name: 'A', show_on_access_screen: true }).show_on_access_screen).toBe(ACCESS_NEEDS_REACH);
    expect(validateSupportContact({ ...EMPTY_SUPPORT_CONTACT, name: 'A', email: 'a@b.c', show_on_access_screen: true })).toEqual({});
  });
  it('replacing: untick the old one first, then save', async () => {
    const { client, calls } = stub({});
    const r = await saveSupportContact(client, { eventId: 'ev', editingId: null, form, displayOrder: 3, replacing }, () => 'err');
    expect(r).toEqual({ ok: true, id: 'x' });
    expect(calls[0]).toBe('update {"show_on_access_screen":false} #old');
    expect(calls[1]).toMatch(/^insert .*"display_order":3,"show_on_access_screen":true,"event_id":"ev"/);
  });
  it('a failed save puts the old access-screen contact back; unique violation asks to retry', async () => {
    const { client, calls } = stub({ insert: [{ data: null, error: { code: '23505' } }] });
    const r = await saveSupportContact(client, { eventId: 'ev', editingId: null, form, displayOrder: 0, replacing }, () => 'err');
    expect(r).toMatchObject({ ok: false, refresh: true });
    expect(calls[calls.length - 1]).toBe('update {"show_on_access_screen":true} #old');
  });
  it('zero rows = refused by the database', async () => {
    const { client } = stub({ update: [{ data: [], error: null }] });
    const r = await saveSupportContact(client, { eventId: 'ev', editingId: 'c1', form: { ...form, show_on_access_screen: false }, displayOrder: 0, replacing: null }, () => 'err');
    expect(r).toMatchObject({ ok: false, message: 'You don’t have permission to change this event’s contacts.' });
  });
  it('welcome bullets are trimmed and blanks dropped', () => {
    expect(cleanBullets([' a ', '', '  ', 'b'])).toEqual(['a', 'b']);
  });
});
