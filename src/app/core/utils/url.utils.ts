/** True for empty strings or absolute http(s) URLs. */
export function isValidHttpUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
  } catch {
    return false;
  }
}

/** Adds `https://` when the user typed a bare domain ("linkedin.com/in/x"). */
export function normalizeUrl(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** Returns the URL only when it is a safe http(s) link, otherwise an empty string. */
export function safeUrl(value: string | null | undefined): string {
  const normalized = normalizeUrl(value);
  return normalized && isValidHttpUrl(normalized) ? normalized : '';
}

/**
 * LinkedIn people search for whoever recruits at a company: Talent Acquisition
 * or a related title (recruiter, recrutador/a, people partner). The company name
 * goes in quotes so the results stay on that company.
 */
export function linkedinRecruiterSearchUrl(companyName: string | null | undefined): string {
  const company = (companyName ?? '').replace(/["()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!company) return '';
  const keywords =
    `"${company}" AND ("talent acquisition" OR recruiter OR recrutador OR recrutadora` +
    ` OR "people partner")`;
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(keywords)}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return true;
  return EMAIL_RE.test(value.trim());
}

/** Builds a wa.me link from a phone number in any format. */
export function whatsappLink(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? `https://wa.me/${digits}` : '';
}

export function isValidPhone(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return true;
  const digits = value.replace(/\D/g, '');
  return /^[+\d\s().-]+$/.test(value.trim()) && digits.length >= 8 && digits.length <= 15;
}
