import React from 'react';
import { resolveAssetUrl } from '../lib/api';

interface ProductBlurBackdropProps {
  imageUrl?: string | null;
  grayscale?: boolean;
  subtle?: boolean;
}

export const ProductBlurBackdrop: React.FC<ProductBlurBackdropProps> = ({
  imageUrl,
  grayscale = false,
  subtle = false,
}) => {
  if (!imageUrl) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] select-none"
    >
      <img
        src={resolveAssetUrl(imageUrl)}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        className={`w-full h-full object-cover object-center scale-115 blur-lg saturate-135 transform-gpu ${
          grayscale
            ? 'grayscale opacity-45'
            : subtle
            ? 'opacity-72'
            : 'opacity-85'
        }`}
      />
      {/* Light-mode translucent white frost for crisp text legibility */}
      <div
        className={
          subtle
            ? 'absolute inset-0 bg-white/68'
            : 'absolute inset-0 bg-white/56'
        }
      />
      {/* Directional contrast veil keeping card typography razor-sharp over any photo */}
      <div className="absolute inset-0 bg-gradient-to-b from-white/5 via-white/36 to-white/88" />
    </div>
  );
};
