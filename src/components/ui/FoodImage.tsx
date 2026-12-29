import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface FoodImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  eager?: boolean;
}

export const FoodImage: React.FC<FoodImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  eager = false,
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAE7FD] text-[#5A50D4] ${className}`}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className="h-6 w-6 opacity-70" />
        {fallbackLabel && (
          <span className="mt-1 px-2 text-center text-[11px] font-medium line-clamp-1">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#EFEDF9] ${className}`}>
      {!loaded && (
        <div className="skeleton-shimmer absolute inset-0" aria-hidden="true" />
      )}
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-300 ease-out ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};
