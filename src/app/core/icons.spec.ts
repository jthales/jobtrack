import {
  FOLLOW_UP_STATE_META,
  INTERACTION_META,
  STATUS_META,
  TEMPLATE_CATEGORY_META,
  TIMELINE_KIND_META,
} from './domain/catalog';
import { APP_ICONS } from './icons';

describe('APP_ICONS registry', () => {
  const registered = new Set(APP_ICONS.map((icon) => icon.name));

  it('registers icons by kebab-case name with drawable nodes', () => {
    expect(registered.has('calendar-plus')).toBe(true);
    expect(registered.has('x')).toBe(true);
    expect(APP_ICONS.every((icon) => Array.isArray(icon.node) && icon.node.length > 0)).toBe(true);
  });

  it.each([
    ['STATUS_META', STATUS_META],
    ['INTERACTION_META', INTERACTION_META],
    ['TIMELINE_KIND_META', TIMELINE_KIND_META],
    ['TEMPLATE_CATEGORY_META', TEMPLATE_CATEGORY_META],
    ['FOLLOW_UP_STATE_META', FOLLOW_UP_STATE_META],
  ] as const)('includes every icon referenced by %s', (_name, meta) => {
    const missing = Object.values(meta as Record<string, { icon: string }>)
      .map((entry) => entry.icon)
      .filter((icon) => !registered.has(icon));
    expect(missing).toEqual([]);
  });
});
