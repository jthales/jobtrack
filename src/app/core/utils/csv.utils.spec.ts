import { escapeCsvCell, toCsv } from './csv.utils';

describe('csv.utils', () => {
  it('escapes quotes, separators and line breaks', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell('a"b')).toBe('"a""b"');
    expect(escapeCsvCell('a;b')).toBe('"a;b"');
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('a\nb')).toBe('"a\nb"');
    expect(escapeCsvCell('a\r\nb')).toBe('"a\r\nb"');
  });

  it('serialises primitives and empty values', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell(1500)).toBe('1500');
    expect(escapeCsvCell(-5)).toBe('-5');
    expect(escapeCsvCell(true)).toBe('true');
  });

  it('neutralises spreadsheet formula injection in strings', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+cmd')).toBe("'+cmd");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@foo')).toBe("'@foo");
    expect(escapeCsvCell('=HYPERLINK("x";"y")')).toBe(`"'=HYPERLINK(""x"";""y"")"`);
  });

  it('builds a CSV document with ; separator and CRLF line endings', () => {
    expect(
      toCsv(
        ['Empresa', 'Cargo'],
        [
          ['Polvo', 'Dev; Senior'],
          [null, 'QA'],
        ],
      ),
    ).toBe('Empresa;Cargo\r\nPolvo;"Dev; Senior"\r\n;QA');
    expect(toCsv(['A', 'B'], [[1, 2]], ',')).toBe('A,B\r\n1,2');
  });
});
