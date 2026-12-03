import { CandidateProfile, EMPTY_PROFILE } from '../models';
import {
  formatHighlights,
  formatList,
  isProfileEmpty,
  isProfileReady,
  profileVariables,
  relevantSkills,
  skillKey,
} from './profile';

const PROFILE: CandidateProfile = {
  portfolioUrl: 'https://example.dev',
  skills: ['Angular', 'React', 'TypeScript', '.NET', 'AWS (ECS, EKS)', 'Micro-frontends', 'C#'],
  pt: {
    pitch: '  Sou engenheira de software sênior.  ',
    summary: 'Construo plataformas bancárias.',
    highlights: '- Reduzi o p95 em 40%\n\n• Liderei micro-frontends\n  Levei o app para 4 países  ',
  },
  en: { pitch: 'I am a senior software engineer.', summary: '', highlights: '' },
};

describe('profile', () => {
  it('compares technologies ignoring case, punctuation, versions and details', () => {
    expect(skillKey('Angular 17')).toBe('angular');
    expect(skillKey('AWS (ECS, EKS)')).toBe('aws');
    expect(skillKey('Node.js')).toBe(skillKey('NodeJS'));
    expect(skillKey('.NET Core')).toBe(skillKey('.NET 8'));
    expect(skillKey('Microfrontend')).toBe(skillKey('Micro-frontends'));
    expect(skillKey('TS')).toBe(skillKey('TypeScript'));
    expect(skillKey('C#')).toBe(skillKey('csharp'));
    // AngularJS and React Native are different technologies.
    expect(skillKey('AngularJS')).not.toBe(skillKey('Angular'));
    expect(skillKey('React Native')).not.toBe(skillKey('React'));
  });

  it('lists only the job technologies that are in the profile, in the job order', () => {
    const job = ['TypeScript', 'Angular 17', 'GraphQL', 'AWS', 'Microfrontend', 'React Native'];
    expect(relevantSkills(job, PROFILE.skills, 'pt')).toBe(
      'TypeScript, Angular 17, AWS e Microfrontend',
    );
    expect(relevantSkills(job, PROFILE.skills, 'en', 2)).toBe('TypeScript and Angular 17');
    expect(relevantSkills(['Vue', 'Python'], PROFILE.skills, 'pt')).toBe('');
    expect(relevantSkills(job, [], 'pt')).toBe('');
    expect(relevantSkills(['Angular', 'angular'], PROFILE.skills, 'pt')).toBe('Angular');
  });

  it('formats lists in Portuguese and English', () => {
    expect(formatList([], 'pt')).toBe('');
    expect(formatList(['A'], 'en')).toBe('A');
    expect(formatList(['A', 'B'], 'pt')).toBe('A e B');
    expect(formatList(['A', 'B', 'C'], 'en')).toBe('A, B, and C');
  });

  it('turns highlights into a bulleted list', () => {
    expect(formatHighlights(PROFILE.pt.highlights)).toBe(
      '• Reduzi o p95 em 40%\n• Liderei micro-frontends\n• Levei o app para 4 países',
    );
    expect(formatHighlights('  \n ')).toBe('');
  });

  it('builds the profile variables for the chosen language', () => {
    expect(profileVariables(PROFILE, 'pt')).toEqual({
      candidatePitch: 'Sou engenheira de software sênior.',
      candidateSummary: 'Construo plataformas bancárias.',
      candidateHighlights:
        '• Reduzi o p95 em 40%\n• Liderei micro-frontends\n• Levei o app para 4 países',
      portfolioUrl: 'https://example.dev',
    });
    // No fallback to the other language: an English message never gets Portuguese text.
    expect(profileVariables(PROFILE, 'en').candidateSummary).toBe('');
  });

  it('knows when a language is ready and when the profile is empty', () => {
    expect(isProfileReady(PROFILE, 'pt')).toBe(true);
    expect(isProfileReady(PROFILE, 'en')).toBe(false);
    expect(isProfileEmpty(EMPTY_PROFILE)).toBe(true);
    expect(isProfileEmpty({ ...EMPTY_PROFILE, skills: ['Angular'] })).toBe(false);
    expect(isProfileEmpty(PROFILE)).toBe(false);
  });
});
