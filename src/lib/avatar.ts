export type AvatarShape = 'circle' | 'squircle';
export type AvatarRingStyle = 'rose' | 'pearl' | 'minimal';
export type AvatarFilterTone = 'natural' | 'warm' | 'mono';
export type AvatarCompressionPreset = 'ultra' | 'balanced' | 'hd';

export interface UserAvatarSettings {
  zoom: number;
  offsetX: number;
  offsetY: number;
  shape: AvatarShape;
  ringStyle: AvatarRingStyle;
  filter: AvatarFilterTone;
  showInCommunity: boolean;
  preset?: AvatarCompressionPreset;
  compressedBytes?: number;
  originalBytes?: number;
  version?: number;
}

export const CB_DEFAULT_AVATAR_PATH = '/brand/cb-logo-icon.png';
export const CB_MAIN_LOGO_PATH = '/brand/cb-logo.png';

export const DEFAULT_AVATAR_SETTINGS: UserAvatarSettings = {
  zoom: 1,
  offsetX: 50,
  offsetY: 50,
  shape: 'circle',
  ringStyle: 'rose',
  filter: 'natural',
  showInCommunity: true,
  preset: 'balanced',
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

export function normalizeAvatarSettings(
  input?: Partial<UserAvatarSettings> | null
): UserAvatarSettings {
  const shape: AvatarShape = input?.shape === 'squircle' ? 'squircle' : 'circle';
  const ringStyle: AvatarRingStyle =
    input?.ringStyle === 'pearl' || input?.ringStyle === 'minimal' ? input.ringStyle : 'rose';
  const filter: AvatarFilterTone =
    input?.filter === 'warm' || input?.filter === 'mono' ? input.filter : 'natural';
  const preset: AvatarCompressionPreset =
    input?.preset === 'ultra' || input?.preset === 'hd' ? input.preset : 'balanced';

  const normalized: UserAvatarSettings = {
    zoom: clampNumber(input?.zoom, 1, 2.5, DEFAULT_AVATAR_SETTINGS.zoom),
    offsetX: clampNumber(input?.offsetX, 0, 100, DEFAULT_AVATAR_SETTINGS.offsetX),
    offsetY: clampNumber(input?.offsetY, 0, 100, DEFAULT_AVATAR_SETTINGS.offsetY),
    shape,
    ringStyle,
    filter,
    showInCommunity:
      typeof input?.showInCommunity === 'boolean'
        ? input.showInCommunity
        : DEFAULT_AVATAR_SETTINGS.showInCommunity,
    preset,
  };

  if (
    typeof input?.compressedBytes === 'number' &&
    Number.isFinite(input.compressedBytes) &&
    input.compressedBytes > 0
  ) {
    normalized.compressedBytes = Math.round(input.compressedBytes);
  }
  if (
    typeof input?.originalBytes === 'number' &&
    Number.isFinite(input.originalBytes) &&
    input.originalBytes > 0
  ) {
    normalized.originalBytes = Math.round(input.originalBytes);
  }
  if (typeof input?.version === 'number' && Number.isFinite(input.version) && input.version > 0) {
    normalized.version = Math.round(input.version);
  }

  return normalized;
}
