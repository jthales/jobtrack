import { DEFAULT_SETTINGS } from '../models';
import { normalizeProfile } from './data-schema';
import {
  buildProfileFile,
  parseProfileFile,
  PROFILE_FILE_MAX_CHARS,
  ProfileFileError,
} from './profile-file';

const PROFILE = normalizeProfile({
  portfolioUrl: 'example.dev',
  skills: 'Angular, React; TypeScript, angular',
  pt: { pitch: 'Sou dev.', summary: 'Resumo.', highlights: 'Um\nDois' },
  en: { pitch: 'I am a dev.' },
});

describe('profile file', () => {
  it('normalizes the profile defensively', () => {
    expect(PROFILE).toEqual({
      portfolioUrl: 'https://example.dev',
      skills: ['Angular', 'React', 'TypeScript'],
      pt: { pitch: 'Sou dev.', summary: 'Resumo.', highlights: 'Um\nDois' },
      en: { pitch: 'I am a dev.', summary: '', highlights: '' },
    });
    expect(
      normalizeProfile({ portfolioUrl: 'javascript:alert(1)', skills: [1, 'x'.repeat(80)] }),
    ).toMatchObject({ portfolioUrl: '', skills: [] });
    expect(normalizeProfile('nope')).toEqual(DEFAULT_SETTINGS.profile);
  });

  it('exports and imports name + profile only', () => {
    const json = buildProfileFile(
      { candidateName: 'Ana Souza', profile: PROFILE },
      '2026-12-02T12:00:00.000Z',
    );
    expect(JSON.parse(json)).toMatchObject({ app: 'jobtrack', kind: 'profile', version: 1 });
    expect(parseProfileFile(json)).toEqual({ candidateName: 'Ana Souza', profile: PROFILE });
  });

  it('rejects files that are not a JobTrack profile', () => {
    expect(() => parseProfileFile('{oops')).toThrow(ProfileFileError);
    expect(() => parseProfileFile(JSON.stringify({ app: 'jobtrack', data: {} }))).toThrow(
      /não é um perfil/,
    );
    expect(() =>
      parseProfileFile(
        JSON.stringify({ app: 'jobtrack', kind: 'profile', version: 9, profile: {} }),
      ),
    ).toThrow(/mais recente/);
    expect(() => parseProfileFile(' '.repeat(PROFILE_FILE_MAX_CHARS + 1))).toThrow(/grande/);
  });
});
