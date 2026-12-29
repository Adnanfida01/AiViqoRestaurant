import React, { useEffect, useState } from 'react';
import { Bookmark, ChevronLeft, Clock, Flame, Users } from 'lucide-react';
import type { MenuProduct } from '../../types/restaurant';
import { formatCurrency } from '../../lib/utils';
import { FoodImage } from '../ui/FoodImage';

interface DishDetailModalProps {
  product: MenuProduct | null;
  currency: string;
  onClose: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: (product: MenuProduct) => void;
}

/**
 * Mirrors the exact center screen of the design reference:
 * Full-bleed dish photo top, white circular back & bookmark buttons,
 * rising rounded-[32px] white sheet, centered title, 3 pastel capsule pills,
 * 3 pastel macro/stat ring cards (blush, mint, peach), and underline tabs.
 */
export const DishDetailModal: React.FC<DishDetailModalProps> = ({
  product,
  currency,
  onClose,
  primaryActionLabel,
  onPrimaryAction,
}) => {
  const [tab, setTab] = useState<'description' | 'ingredients' | 'options'>('description');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!product) return;
    setTab('description');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const prot = product.proteinG ?? 24;
  const carb = product.carbsG ?? 35;
  const fat = product.fatG ?? 18;
  const totalMacro = Math.max(1, prot + carb + fat);
  const ringCircumference = 2 * Math.PI * 24; // ~150.8

  const macros = [
    {
      label: 'Protein',
      pct: Math.round((prot / totalMacro) * 100),
      val: `${prot}g`,
      bg: 'bg-[#FAEBF2]',
      stroke: '#E86B9D',
      valColor: 'text-[#C43C75]',
    },
    {
      label: 'Carbs',
      pct: Math.round((carb / totalMacro) * 100),
      val: `${carb}g`,
      bg: 'bg-[#ECF8EC]',
      stroke: '#68D258',
      valColor: 'text-[#1F7A3E]',
    },
    {
      label: 'Fat',
      pct: Math.round((fat / totalMacro) * 100),
      val: `${fat}g`,
      bg: 'bg-[#FEF0E3]',
      stroke: '#F08A2E',
      valColor: 'text-[#C25713]',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1B1B2F]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[94vh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[34px] bg-white shadow-dock sm:rounded-[34px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top full-bleed photo with white floating circles */}
        <div className="relative h-64 w-full shrink-0 bg-[#ECEBFF]">
          <FoodImage src={product.imageUrl} alt={product.name} className="h-full w-full" fallbackLabel={product.name} />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/30 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft transition-transform active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setSaved((s) => !s)}
            aria-label="Bookmark dish"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1B1B2F] shadow-soft transition-transform active:scale-95"
          >
            <Bookmark className={`h-4 w-4 ${saved ? 'fill-[#1B1B2F]' : ''}`} />
          </button>
        </div>

        {/* Rising white rounded sheet */}
        <div className="relative -mt-7 flex-1 overflow-y-auto rounded-t-[32px] bg-white px-6 pt-6 pb-6">
          <h2 className="text-center font-display text-2xl font-extrabold leading-tight tracking-tight text-[#1B1B2F]">
            {product.name}
          </h2>
          {product.nameUr && (
            <p className="mt-1 text-center text-xs font-semibold text-[#7E75E6]">{product.nameUr}</p>
          )}

          {/* 3 Centered Pastel Pills */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEED4] px-3 py-1.5 text-[#7C4706]">
              <Flame className="h-3.5 w-3.5 text-[#E87A2A]" />
              {product.calories ?? 420} kcal
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8F0] px-3 py-1.5 text-[#A1305D]">
              <Clock className="h-3.5 w-3.5 text-[#E86B9D]" />
              {product.prepTimeMin ?? 15} min
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E8E6FC] px-3 py-1.5 text-[#4E46C6]">
              <Users className="h-3.5 w-3.5 text-[#7E75E6]" />
              Serves {product.servings ?? 1}
            </span>
          </div>

          {/* 3 Pastel Ring Cards */}
          <div className="mt-5 grid grid-cols-3 gap-3">
            {macros.map((m) => (
              <div
                key={m.label}
                className={`flex flex-col items-center rounded-[24px] ${m.bg} px-2 py-3.5`}
              >
                <div className="relative h-16 w-16">
                  <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
                    <circle cx="30" cy="30" r="24" fill="none" stroke="#FFFFFF" strokeWidth="5.5" />
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill="none"
                      stroke={m.stroke}
                      strokeWidth="5.5"
                      strokeDasharray={`${(m.pct / 100) * ringCircumference} ${ringCircumference}`}
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
                    <span className="text-xs font-extrabold text-[#1B1B2F]">{m.pct}%</span>
                    <span className={`text-[10px] font-semibold ${m.valColor}`}>{m.val}</span>
                  </div>
                </div>
                <span className="mt-2 text-xs font-bold text-[#1B1B2F]">{m.label}</span>
              </div>
            ))}
          </div>

          {/* Underline Tabs */}
          <div className="mt-6 flex border-b border-[#EAE9F4] text-xs font-bold">
            {(
              [
                ['description', 'Description'],
                ['ingredients', 'Ingredients'],
                ['options', 'Options'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`flex-1 pb-2.5 border-b-2 transition-colors ${
                  tab === k ? 'border-[#7E75E6] text-[#1B1B2F]' : 'border-transparent text-[#8E91A8]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="mt-4 min-h-[76px]">
            {tab === 'description' && (
              <div>
                <h3 className="text-sm font-bold text-[#1B1B2F]">Description</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5F627A]">
                  {product.description || 'Prepared fresh to order using house-blended spices and seasonal produce.'}
                </p>
              </div>
            )}

            {tab === 'ingredients' && (
              <div className="space-y-2">
                {product.recipe && product.recipe.length > 0 ? (
                  product.recipe.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-2xl bg-[#F5F4FC] px-3.5 py-2 text-xs"
                    >
                      <span className="font-semibold text-[#1B1B2F]">{r.name}</span>
                      <span className="font-mono font-bold text-[#7E75E6] tabular-nums">
                        {r.qty} {r.unit}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[#5F627A]">No recipe ingredients linked to this dish yet.</p>
                )}
              </div>
            )}

            {tab === 'options' && (
              <div className="space-y-2">
                {(product.variants?.length || 0) === 0 && (product.addons?.length || 0) === 0 ? (
                  <p className="text-xs text-[#5F627A]">Standard single serving — no extra variants configured.</p>
                ) : (
                  <>
                    {(product.variants || []).map((v) => (
                      <div key={v.id} className="flex items-center justify-between rounded-2xl bg-[#F5F4FC] px-3.5 py-2 text-xs">
                        <span className="font-semibold text-[#1B1B2F]">{v.name}</span>
                        <span className="font-mono text-[#5F627A] tabular-nums">
                          {v.priceDelta === 0 ? 'Base price' : `+${formatCurrency(v.priceDelta, currency)}`}
                        </span>
                      </div>
                    ))}
                    {(product.addons || []).map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-2xl bg-[#ECF8EC] px-3.5 py-2 text-xs">
                        <span className="font-semibold text-[#1F7A3E]">+ {a.name}</span>
                        <span className="font-mono font-bold text-[#1F7A3E] tabular-nums">
                          +{formatCurrency(a.price, currency)}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 pt-4 border-t border-[#EAE9F4]">
            <div>
              <p className="text-[11px] font-semibold text-[#8E91A8]">Menu Price</p>
              <p className="font-mono text-xl font-extrabold text-[#1B1B2F] tabular-nums">
                {formatCurrency(product.price, currency)}
              </p>
            </div>
            {onPrimaryAction && (
              <button
                type="button"
                onClick={() => onPrimaryAction(product)}
                className="min-h-[48px] flex-1 rounded-full bg-[#EE6C9C] px-6 text-sm font-bold text-white shadow-soft transition-colors hover:bg-[#DF598A]"
              >
                {primaryActionLabel || 'Open in POS'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
