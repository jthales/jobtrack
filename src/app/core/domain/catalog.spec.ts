import { APPLICATION_STATUSES, INTERACTION_TYPES, TEMPLATE_CATEGORIES } from '../models';
import {
  INTERACTION_META,
  isClosedStatus,
  labelOf,
  PLATFORM_OPTIONS,
  platformLabel,
  STATUS_LIST,
  STATUS_META,
  STATUS_ORDER,
  TEMPLATE_CATEGORY_META,
} from './catalog';

describe('catalog', () => {
  it('describes every status in pipeline order', () => {
    expect(STATUS_LIST.map((s) => s.value)).toEqual([...APPLICATION_STATUSES]);
    expect(STATUS_ORDER.saved).toBe(0);
    expect(STATUS_ORDER.withdrawn).toBe(11);
    for (const status of APPLICATION_STATUSES) {
      expect(STATUS_META[status].color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('covers every interaction type and template category', () => {
    expect(Object.keys(INTERACTION_META).sort()).toEqual([...INTERACTION_TYPES].sort());
    expect(Object.keys(TEMPLATE_CATEGORY_META).sort()).toEqual([...TEMPLATE_CATEGORIES].sort());
  });

  it('identifies closed statuses', () => {
    expect(isClosedStatus('hired')).toBe(true);
    expect(isClosedStatus('rejected')).toBe(true);
    expect(isClosedStatus('withdrawn')).toBe(true);
    expect(isClosedStatus('offer')).toBe(false);
  });

  it('resolves labels', () => {
    expect(labelOf(PLATFORM_OPTIONS, 'company_site')).toBe('Site da empresa');
    expect(labelOf(PLATFORM_OPTIONS, null)).toBe('—');
    expect(platformLabel('other', ' Remote OK ')).toBe('Remote OK');
    expect(platformLabel('other', '')).toBe('Outra');
    expect(platformLabel('linkedin', 'ignored')).toBe('LinkedIn');
  });
});
