import { describe, expect, it } from 'vitest';
import {
  appRule,
  buildVisibilityPatch,
  describeChanges,
  groupedModules,
  initialVisibility,
  isVisibilityDirty,
  nextModuleList,
} from './modulesVisibility';
import { applyPreset, matchPreset } from './audiencePresets';

describe('appRule (FR-003)', () => {
  it('maps modules with an app switch to their menu key', () => {
    expect(appRule('games')).toEqual({ kind: 'toggle', menuKey: 'interactives' });
    expect(appRule('event-photos')).toEqual({ kind: 'toggle', menuKey: 'event_photos' });
    expect(appRule('info-center')).toEqual({ kind: 'toggle', menuKey: 'info' });
  });
  it('words the fixed rules', () => {
    expect(appRule('agenda')).toEqual({ kind: 'rule', text: 'Always in the app menu' });
    expect(appRule('faqs')).toMatchObject({ text: 'Always in the app’s bottom bar' });
    expect(appRule('networking')).toMatchObject({ text: 'Follows Networking in Event details' });
    expect(appRule('planner-tasks')).toMatchObject({ text: 'Bendie Planner only, not in the app' });
  });
});

describe('initialVisibility and patch', () => {
  it('never configured → every optional module ticked', () => {
    const s = initialVisibility({ portal_setup_modules: null }, ['bendie']);
    expect(s.modules).toContain('faqs');
    expect(s.modules).not.toContain('agenda'); // always included, not optional
    expect(s.chatEnabled).toBe(true);
    expect(s.status).toBe('draft');
  });
  it('writes only changed columns', () => {
    const ev = { portal_setup_modules: ['faqs', 'configured:bendie'], disabled_menu_items: [], chat_enabled: true, status: 'draft' };
    const before = initialVisibility(ev, ['bendie']);
    expect(buildVisibilityPatch(ev, before, before, ['bendie'])).toEqual({});
    const after = { ...before, hiddenInApp: ['expo'] };
    expect(isVisibilityDirty(before, after)).toBe(true);
    expect(buildVisibilityPatch(ev, before, after, ['bendie'])).toEqual({ disabled_menu_items: ['expo'] });
  });
  it('keeps the other product’s choices and adds markers', () => {
    expect(nextModuleList(['planner-tasks', 'faqs'], ['news'], ['bendie']).sort()).toEqual(['configured:bendie', 'news', 'planner-tasks'].sort());
  });
});

describe('describeChanges (US1/AC3)', () => {
  const ev = { portal_setup_modules: ['configured:bendie'], disabled_menu_items: [], chat_enabled: true, status: 'draft' };
  const before = initialVisibility(ev, ['bendie']);
  it('describes Studio, readiness, app, chat and status changes', () => {
    const after = { ...before, modules: ['faqs'], hiddenInApp: ['expo'], chatEnabled: false, status: 'published' };
    const lines = describeChanges(ev, before, after, ['bendie']);
    expect(lines).toContain('Adds FAQs to Studio (under Information & content)');
    expect(lines).toContain('Readiness will count FAQs as recommended');
    expect(lines).toContain('Hides Expo directory from attendees in the app');
    expect(lines.some((l) => l.startsWith('Turns off Chats'))).toBe(true);
    expect(lines[0]).toMatch(/^Changes the status from Draft to Published/);
  });
  it('groups readiness lines on a first save', () => {
    const fresh = { portal_setup_modules: null, disabled_menu_items: [], chat_enabled: true, status: 'draft' };
    const b = initialVisibility(fresh, ['bendie']);
    const lines = describeChanges(fresh, b, { ...b, modules: b.modules.filter((k) => k !== 'faqs') }, ['bendie']);
    expect(lines.filter((l) => l.startsWith('Readiness will count'))).toHaveLength(1);
    expect(lines).toContain('Readiness will stop checking FAQs');
  });
  it('is empty when nothing changed', () => {
    expect(describeChanges(ev, before, before, ['bendie'])).toEqual([]);
  });
  it('hides Planner groups on Bendie-only events', () => {
    expect(groupedModules(['bendie']).some((g) => g.category === 'Event operations')).toBe(false);
    expect(groupedModules(['bendie', 'planner']).some((g) => g.category === 'Event operations')).toBe(true);
  });
});

describe('audience presets (FR-006)', () => {
  it('matches §1f', () => {
    expect(matchPreset({ event_type: 'conference', networking_mode: 'full', interests_enabled: true })).toBe('external');
    expect(matchPreset({ event_type: 'conference', networking_mode: 'disabled', interests_enabled: false })).toBe('internal');
    expect(matchPreset({ event_type: 'teambuilding', networking_mode: 'attendees_only', interests_enabled: false })).toBe('team_in_house');
    expect(matchPreset({ event_type: 'teambuilding', networking_mode: 'full', interests_enabled: true })).toBe('team_outbound');
    expect(matchPreset({ event_type: 'hybrid', networking_mode: 'full', interests_enabled: true })).toBe('custom');
  });
  it('applies presets, keeping a fitting value for Internal', () => {
    expect(applyPreset('external', { event_type: 'teambuilding', networking_mode: 'disabled', interests_enabled: false })).toEqual({ event_type: 'conference', networking_mode: 'full', interests_enabled: true });
    expect(applyPreset('internal', { event_type: 'teambuilding', networking_mode: 'full', interests_enabled: true })).toEqual({ event_type: 'teambuilding', networking_mode: 'attendees_only', interests_enabled: false });
    const custom = { event_type: 'hybrid', networking_mode: 'full', interests_enabled: false };
    expect(applyPreset('custom', custom)).toBe(custom);
  });
});

import { appearanceFormFrom, appearancePayload, previewHero, previewIcon, wordingFormFrom, wordingPayload, wordingSample } from './appearance';

describe('appearance (039)', () => {
  const form = appearanceFormFrom({ hero_title: null, hero_description: '', image_url: 'https://x/card.jpg', theme_label: 'Energy', other: 'ignored' });
  it('reads only its own fields, empty as ""', () => {
    expect(form.hero_title).toBe('');
    expect(form.theme_label).toBe('Energy');
    expect('other' in form).toBe(false);
  });
  it('saves empty and blank text as null', () => {
    const p = appearancePayload({ ...form, hero_title: '   ', category_label: ' Summit ' });
    expect(p.hero_title).toBeNull();
    expect(p.category_label).toBe('Summit');
    expect(Object.keys(p)).not.toContain('facilitator_label_plural');
  });
  it('applies the app fallbacks (§1b)', () => {
    const h = previewHero(form, { name: 'Summit 2027', description: 'Three days' });
    expect(h).toMatchObject({ title: 'Summit 2027', subtitle: 'Three days', imageUrl: 'https://x/card.jpg', categoryLabel: 'Event', themeLabel: 'Energy' });
    expect(previewHero({ ...form, theme_label: '' }, {}).themeLabel).toBeNull();
  });
  it('wording payload and sample', () => {
    const w = wordingFormFrom({ facilitator_label_singular: 'Coach' });
    expect(wordingPayload(w)).toEqual({ facilitator_label_singular: 'Coach', facilitator_label_plural: null, feedback_form_url: null });
    expect(wordingSample(w)).toEqual({ singular: 'Coach', plural: 'Speakers' });
  });
});

describe('previewIcon (039 review #2)', () => {
  it('emoji stays, Ionicons names map, unknown names get a neutral icon', () => {
    expect(previewIcon('🚀')).toEqual({ kind: 'emoji', text: '🚀' });
    expect(previewIcon('flash')).toEqual({ kind: 'icon', name: 'bolt' });
    expect(previewIcon('rocket-outline')).toEqual({ kind: 'icon', name: 'rocket_launch' });
    expect(previewIcon('something-else')).toEqual({ kind: 'icon', name: 'label' });
  });
});
