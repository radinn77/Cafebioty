import React, { useEffect, useState } from 'react';
import { BadgeCheck, Camera } from 'lucide-react';
import { resolveApiUrl } from '../lib/api';
import {
  CB_DEFAULT_AVATAR_PATH,
  normalizeAvatarSettings,
  type UserAvatarSettings,
} from '../lib/avatar';

interface UserAvatarProps {
  avatarUrl?: string | null;
  previewDataUrl?: string | null;
  settings?: Partial<UserAvatarSettings> | null;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'studio';
  verifiedBadge?: boolean;
  editable?: boolean;
  editLabel?: string;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-7 h-7',
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
  studio: 'w-28 h-28 sm:w-32 sm:h-32',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarUrl,
  previewDataUrl,
  settings,
  alt = 'cafebioty user',
  size = 'md',
  verifiedBadge = false,
  editable = false,
  editLabel,
  onClick,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const effectiveSource = previewDataUrl || (avatarUrl ? resolveApiUrl(avatarUrl) : null);

  useEffect(() => {
    setFailed(false);
  }, [effectiveSource]);

  const normalized = normalizeAvatarSettings(settings);
  const usingCustomPhoto = Boolean(effectiveSource && !failed);
  const imageSrc = usingCustomPhoto ? effectiveSource! : CB_DEFAULT_AVATAR_PATH;

  const shapeClass =
    normalized.shape === 'squircle'
      ? size === 'xs' || size === 'sm'
        ? 'rounded-xl'
        : size === 'studio'
        ? 'rounded-[32px]'
        : 'rounded-2xl'
      : 'rounded-full';

  const ringClass =
    normalized.ringStyle === 'pearl'
      ? 'p-[2px] bg-gradient-to-tr from-[#FCE8F0] via-[#FFFFFF] to-[#F3C9D8] shadow-[0_3px_12px_rgba(226,115,150,0.18)]'
      : normalized.ringStyle === 'minimal'
      ? 'p-[1.5px] bg-black/[0.08]'
      : 'p-[2px] bg-gradient-to-tr from-[#F7C3D5] via-[#E681A3] to-[#D45D83] shadow-[0_4px_14px_rgba(226,115,150,0.28)]';

  const filterStyle =
    usingCustomPhoto && normalized.filter === 'warm'
      ? 'sepia(0.18) saturate(1.16) contrast(1.03)'
      : usingCustomPhoto && normalized.filter === 'mono'
      ? 'grayscale(1) contrast(1.08)'
      : 'none';

  const imgStyle: React.CSSProperties = usingCustomPhoto
    ? {
        objectPosition: `${normalized.offsetX}% ${normalized.offsetY}%`,
        transform: `scale(${normalized.zoom})`,
        transformOrigin: `${normalized.offsetX}% ${normalized.offsetY}%`,
        filter: filterStyle,
      }
    : {
        objectPosition: '50% 50%',
      };

  const content = (
    <div className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
      <div className={`w-full h-full ${shapeClass} ${ringClass} transition-all`}>
        <div className={`w-full h-full ${shapeClass} overflow-hidden bg-white flex items-center justify-center`}>
          <img
            src={imageSrc}
            alt={alt}
            loading="lazy"
            onError={() => setFailed(true)}
            style={imgStyle}
            className={`w-full h-full select-none transition-transform duration-150 ${
              usingCustomPhoto ? 'object-cover' : 'object-contain p-[6%]'
            }`}
          />
        </div>
      </div>

      {verifiedBadge && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full bg-white flex items-center justify-center shadow-sm"
        >
          <BadgeCheck className="w-3.5 h-3.5 text-emerald-600" />
        </span>
      )}

      {editable && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -end-0.5 w-6 h-6 rounded-full bg-gradient-to-r from-[#DF6B92] to-[#EE8FAD] text-white border-2 border-white shadow-md flex items-center justify-center"
        >
          <Camera className="w-3 h-3" />
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={editLabel || alt}
        title={editLabel || alt}
        className="inline-flex shrink-0 cursor-pointer hover:opacity-95 active:scale-95 transition-all focus:outline-none"
      >
        {content}
      </button>
    );
  }

  return content;
};
