import { CandidateProfile, UserSettings } from '../models';
import { isRecord, normalizeProfile } from './data-schema';

/** A profile is a few KB; anything much larger is not a profile file. */
export const PROFILE_FILE_MAX_CHARS = 200_000;
const PROFILE_FILE_VERSION = 1;

export class ProfileFileError extends Error {}

export interface ProfileFile {
  app: 'jobtrack';
  kind: 'profile';
  version: number;
  exportedAt: string;
  candidateName: string;
  profile: CandidateProfile;
}

export interface ImportedProfile {
  candidateName: string;
  profile: CandidateProfile;
}

/** JSON with just the name and the professional profile (no applications or contacts). */
export function buildProfileFile(
  settings: Pick<UserSettings, 'candidateName' | 'profile'>,
  exportedAt: string,
): string {
  const file: ProfileFile = {
    app: 'jobtrack',
    kind: 'profile',
    version: PROFILE_FILE_VERSION,
    exportedAt,
    candidateName: settings.candidateName,
    profile: settings.profile,
  };
  return JSON.stringify(file, null, 2);
}

export function parseProfileFile(text: string): ImportedProfile {
  if (text.length > PROFILE_FILE_MAX_CHARS) {
    throw new ProfileFileError('O arquivo é grande demais para ser um perfil do JobTrack.');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProfileFileError('O arquivo não é um JSON válido.');
  }
  if (
    !isRecord(raw) ||
    raw['app'] !== 'jobtrack' ||
    raw['kind'] !== 'profile' ||
    !isRecord(raw['profile'])
  ) {
    throw new ProfileFileError(
      'Este arquivo não é um perfil exportado pelo JobTrack. Para backups completos, use Dados e configurações.',
    );
  }
  const version = raw['version'];
  if (typeof version === 'number' && version > PROFILE_FILE_VERSION) {
    throw new ProfileFileError(
      'O perfil foi exportado por uma versão mais recente do JobTrack. Atualize a aplicação.',
    );
  }
  const name = raw['candidateName'];
  return {
    candidateName: typeof name === 'string' ? name.trim().slice(0, 200) : '',
    profile: normalizeProfile(raw['profile']),
  };
}
