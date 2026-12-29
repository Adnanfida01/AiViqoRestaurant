import React from 'react';
import { UtensilsCrossed } from 'lucide-react';

interface BrandSplashProps {
  fading?: boolean;
  label?: string;
}

export const BrandSplash: React.FC<BrandSplashProps> = ({
  fading = false,
  label = 'Preparing your workspace',
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F5F4FC] px-6 transition-opacity duration-300 ease-out ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-logo flex flex-col items-center text-center">
        <div className="relative flex h-20 w-20 items-center justify-center rounded-[28px] bg-[#7E75E6] text-white shadow-[0_18px_40px_rgba(126,117,230,0.32)]">
          <UtensilsCrossed className="h-9 w-9 stroke-[2.2]" />
          <span className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full border-[3px] border-[#F5F4FC] bg-[#C8F3B9]" />
        </div>

        <h1 className="mt-6 font-display text-2xl font-extrabold tracking-tight text-[#1B1B2F] sm:text-3xl">
          AiViQo <span className="text-[#655BD6]">RestaurantOS</span>
        </h1>
        <p className="mt-1.5 text-sm font-medium text-[#5F627A]">{label}</p>

        <div className="mt-7 h-1.5 w-44 overflow-hidden rounded-full bg-[#E6E3FA]">
          <div className="animate-splash-bar h-full w-1/2 rounded-full bg-[#7E75E6]" />
        </div>
      </div>
    </div>
  );
};
