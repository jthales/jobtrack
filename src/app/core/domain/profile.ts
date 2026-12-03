import { CandidateProfile, ProfileVariable, TemplateLanguage } from '../models';

/** Different spellings of the same technology. */
const SKILL_ALIASES: Readonly<Record<string, string>> = {
  js: 'javascript',
  ts: 'typescript',
  golang: 'go',
  postgres: 'postgresql',
  k8s: 'kubernetes',
  dotnet: 'net',
  netcore: 'net',
  csharp: 'c#',
  amazonwebservices: 'aws',
  microsoftazure: 'azure',
  googlecloud: 'gcp',
  googlecloudplatform: 'gcp',
  microfrontend: 'microfrontends',
  restapi: 'rest',
  restapis: 'rest',
  restful: 'rest',
};

/**
 * Comparable key for a technology name, tolerant to case, punctuation,
 * versions and details in parentheses: "Angular 17" → "angular",
 * "AWS (ECS, EKS)" → "aws", "Node.js" → "node", ".NET Core" → "net".
 * AngularJS is kept apart from Angular on purpose.
 */
export function skillKey(skill: string): string {
  let key = skill
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .trim()
    .replace(/\s+v?\d+(\.\d+)*$/, '')
    .replace(/\.js$/, '')
    .replace(/[\s.\-_/]+/g, '');
  if (key !== 'angularjs') key = key.replace(/^(.{2,})js$/, '$1');
  return SKILL_ALIASES[key] ?? key;
}

/** "A, B e C" / "A, B, and C". */
export function formatList(items: readonly string[], language: TemplateLanguage): string {
  if (items.length <= 1) return items[0] ?? '';
  return new Intl.ListFormat(language === 'pt' ? 'pt-BR' : 'en', {
    style: 'long',
    type: 'conjunction',
  }).format(items);
}

/**
 * Technologies of the job that are also in the profile, in the order (and
 * spelling) of the job. Empty when nothing matches — templates then leave out
 * the sentence instead of claiming experience the candidate did not list.
 */
export function relevantSkills(
  jobStack: readonly string[],
  profileSkills: readonly string[],
  language: TemplateLanguage,
  max = 4,
): string {
  const mine = new Set(profileSkills.map(skillKey).filter(Boolean));
  const seen = new Set<string>();
  const matches: string[] = [];
  for (const tech of jobStack) {
    const key = skillKey(tech);
    if (!key || !mine.has(key) || seen.has(key)) continue;
    seen.add(key);
    matches.push(tech.trim());
  }
  return formatList(matches.slice(0, max), language);
}

/** One result per line, as a bulleted list (existing bullets are normalised). */
export function formatHighlights(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•*–·]\s*/, ''))
    .filter(Boolean)
    .map((line) => `• ${line}`)
    .join('\n');
}

export function profileVariables(
  profile: CandidateProfile,
  language: TemplateLanguage,
): Record<ProfileVariable, string> {
  const text = profile[language];
  return {
    candidatePitch: text.pitch.trim(),
    candidateSummary: text.summary.trim(),
    candidateHighlights: formatHighlights(text.highlights),
    portfolioUrl: profile.portfolioUrl.trim(),
  };
}

/** A language is ready when it has at least the pitch and the summary. */
export function isProfileReady(profile: CandidateProfile, language: TemplateLanguage): boolean {
  const text = profile[language];
  return !!text.pitch.trim() && !!text.summary.trim();
}

export function isProfileEmpty(profile: CandidateProfile): boolean {
  const blank = (language: TemplateLanguage) =>
    !profile[language].pitch.trim() &&
    !profile[language].summary.trim() &&
    !profile[language].highlights.trim();
  return blank('pt') && blank('en') && !profile.skills.length && !profile.portfolioUrl.trim();
}
