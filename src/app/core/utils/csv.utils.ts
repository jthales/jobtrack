export type CsvValue = string | number | boolean | null | undefined;

/** Escapes a single CSV cell (RFC 4180) and neutralises spreadsheet formula injection. */
export function escapeCsvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text) && typeof value === 'string') {
    text = `'${text}`;
  }
  if (/[",;\n\r]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** Builds a CSV document. Uses `;` by default because Excel in pt-BR expects it. */
export function toCsv(headers: string[], rows: CsvValue[][], separator = ';'): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(separator));
  return lines.join('\r\n');
}
