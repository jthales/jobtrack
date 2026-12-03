import {
  isValidEmail,
  isValidHttpUrl,
  isValidPhone,
  linkedinRecruiterSearchUrl,
  normalizeUrl,
  safeUrl,
  whatsappLink,
} from './url.utils';

describe('url.utils', () => {
  it('accepts empty values and http(s) URLs only', () => {
    expect(isValidHttpUrl('')).toBe(true);
    expect(isValidHttpUrl('   ')).toBe(true);
    expect(isValidHttpUrl(null)).toBe(true);
    expect(isValidHttpUrl('https://www.linkedin.com/in/someone')).toBe(true);
    expect(isValidHttpUrl('http://example.com')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('JAVASCRIPT:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidHttpUrl('ftp://example.com')).toBe(false);
    expect(isValidHttpUrl('not a url')).toBe(false);
  });

  it('adds https:// to bare domains and keeps explicit schemes', () => {
    expect(normalizeUrl('linkedin.com/in/x')).toBe('https://linkedin.com/in/x');
    expect(normalizeUrl('  example.com  ')).toBe('https://example.com');
    expect(normalizeUrl('http://a.com')).toBe('http://a.com');
    expect(normalizeUrl('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(normalizeUrl('')).toBe('');
    expect(normalizeUrl(undefined)).toBe('');
  });

  it('safeUrl only returns http(s) links', () => {
    expect(safeUrl('example.com/job')).toBe('https://example.com/job');
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('')).toBe('');
  });

  it('builds WhatsApp links from phone numbers in any format', () => {
    expect(whatsappLink('+55 11 99999-0000')).toBe('https://wa.me/5511999990000');
    expect(whatsappLink('(11) 98888-7777')).toBe('https://wa.me/11988887777');
    expect(whatsappLink('123')).toBe('');
    expect(whatsappLink(null)).toBe('');
  });

  it('validates e-mails and phones (empty is valid)', () => {
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('ana@example.com')).toBe(true);
    expect(isValidEmail('ana@example')).toBe(false);
    expect(isValidEmail('ana example.com')).toBe(false);
    expect(isValidPhone('')).toBe(true);
    expect(isValidPhone('+55 (11) 99999-0000')).toBe(true);
    expect(isValidPhone('1234')).toBe(false);
    expect(isValidPhone('call me maybe 12345678')).toBe(false);
    expect(isValidPhone('1234567890123456')).toBe(false);
  });

  it('builds a LinkedIn people search for recruiters of a company', () => {
    const url = linkedinRecruiterSearchUrl('  Orbital  Pay ');
    expect(url.startsWith('https://www.linkedin.com/search/results/people/?keywords=')).toBe(true);
    const keywords = new URL(url).searchParams.get('keywords');
    expect(keywords).toBe(
      '"Orbital Pay" AND ("talent acquisition" OR recruiter OR recrutador OR recrutadora OR "people partner")',
    );
    // Quotes/parentheses in the name cannot break the boolean query.
    expect(
      new URL(linkedinRecruiterSearchUrl('Acme "Labs" (BR)')).searchParams.get('keywords'),
    ).toMatch(/^"Acme Labs BR" AND /);
    expect(linkedinRecruiterSearchUrl('')).toBe('');
    expect(linkedinRecruiterSearchUrl(null)).toBe('');
  });
});
