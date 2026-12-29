import React from 'react';

const Block: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`skeleton-shimmer rounded-2xl ${className}`} aria-hidden="true" />
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-5 animate-page-in" aria-busy="true" aria-label="Loading dashboard">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-2">
        <Block className="h-7 w-52" />
        <Block className="h-3.5 w-72 max-w-full" />
      </div>
      <Block className="h-10 w-36 rounded-2xl" />
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-3xl border border-[#EAE9F4] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <Block className="h-3.5 w-24" />
            <Block className="h-9 w-9 rounded-2xl" />
          </div>
          <Block className="h-8 w-32" />
          <Block className="h-3 w-20" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div className="lg:col-span-2 rounded-3xl border border-[#EAE9F4] bg-white p-5 space-y-4">
        <Block className="h-5 w-40" />
        <Block className="h-56 w-full rounded-2xl" />
      </div>
      <div className="rounded-3xl border border-[#EAE9F4] bg-white p-5 space-y-3">
        <Block className="h-5 w-32" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Block className="h-11 w-11 shrink-0 rounded-2xl" />
            <div className="flex-1 space-y-1.5">
              <Block className="h-3.5 w-3/4" />
              <Block className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const OrdersSkeleton: React.FC = () => (
  <div className="space-y-4 animate-page-in" aria-busy="true" aria-label="Loading orders">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-2">
        <Block className="h-7 w-48" />
        <Block className="h-3.5 w-64 max-w-full" />
      </div>
      <Block className="h-10 w-full sm:w-64 rounded-2xl" />
    </div>
    <div className="flex gap-2 overflow-hidden">
      {[0, 1, 2, 3, 4].map((i) => (
        <Block key={i} className="h-9 w-20 shrink-0 rounded-xl" />
      ))}
    </div>
    <div className="space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-3xl border border-[#EAE9F4] bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Block className="h-5 w-28" />
              <Block className="h-3 w-40" />
            </div>
            <Block className="h-7 w-24 rounded-lg" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#F2F1FA]">
            <Block className="h-4 w-28" />
            <Block className="h-9 w-32 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const MenuGridSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-page-in" aria-busy="true" aria-label="Loading menu">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <div key={i} className="overflow-hidden rounded-3xl border border-[#EAE9F4] bg-white">
        <Block className="h-40 w-full rounded-none" />
        <div className="p-4 space-y-2.5">
          <Block className="h-4 w-3/4" />
          <Block className="h-3 w-full" />
          <div className="flex items-center justify-between pt-2">
            <Block className="h-5 w-20" />
            <Block className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const CustomersSkeleton: React.FC = () => (
  <div className="space-y-3 animate-page-in" aria-busy="true" aria-label="Loading customers">
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="flex items-center justify-between gap-3 rounded-3xl border border-[#EAE9F4] bg-white p-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Block className="h-11 w-11 shrink-0 rounded-2xl" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <Block className="h-4 w-36 max-w-full" />
            <Block className="h-3 w-28" />
          </div>
        </div>
        <Block className="h-9 w-24 rounded-xl shrink-0" />
      </div>
    ))}
  </div>
);

export const SectionFallback: React.FC = () => (
  <div className="space-y-4 animate-page-in" aria-busy="true" aria-label="Loading view">
    <div className="space-y-2">
      <Block className="h-7 w-44" />
      <Block className="h-3.5 w-64 max-w-full" />
    </div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Block className="h-40 w-full rounded-3xl" />
      <Block className="h-40 w-full rounded-3xl" />
    </div>
    <Block className="h-56 w-full rounded-3xl" />
  </div>
);
