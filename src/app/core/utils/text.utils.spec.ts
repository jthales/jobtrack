import { initials, matchesQuery, normalizeText, parseTags, pluralize } from './text.utils';

describe('text.utils', () => {
  it('normalizes accents, case and whitespace', () => {
    expect(normalizeText('  São Paulo ')).toBe('sao paulo');
    expect(normalizeText('PÓLVO')).toBe('polvo');
    expect(normalizeText(null)).toBe('');
  });

  it('matches every query term against any haystack', () => {
    expect(matchesQuery('sao angular', ['São Paulo', 'Angular dev'])).toBe(true);
    expect(matchesQuery('SENIOR polvo', ['Polvo', 'Senior Software Engineer'])).toBe(true);
    expect(matchesQuery('react', ['São Paulo', 'Angular dev'])).toBe(false);
    expect(matchesQuery('angular react', ['Angular dev'])).toBe(false);
    expect(matchesQuery('', ['anything'])).toBe(true);
    expect(matchesQuery('   ', [])).toBe(true);
    expect(matchesQuery('x', [null, undefined])).toBe(false);
  });

  it('parses and de-duplicates tags', () => {
    expect(parseTags('Angular, TypeScript;  angular\nRxJS')).toEqual([
      'Angular',
      'TypeScript',
      'RxJS',
    ]);
    expect(parseTags(['Node.js', ' node.js ', '', 'React'])).toEqual(['Node.js', 'React']);
    expect(parseTags(null)).toEqual([]);
    expect(parseTags('')).toEqual([]);
  });

  it('computes initials', () => {
    expect(initials('Rafael Moura')).toBe('RM');
    expect(initials('Ana Maria Ribeiro')).toBe('AR');
    expect(initials('Sophie-Anne')).toBe('S');
    expect(initials('')).toBe('?');
    expect(initials(undefined)).toBe('?');
  });

  it('pluralizes', () => {
    expect(pluralize(1, 'contato', 'contatos')).toBe('1 contato');
    expect(pluralize(0, 'contato', 'contatos')).toBe('0 contatos');
    expect(pluralize(3, 'contato', 'contatos')).toBe('3 contatos');
  });
});
