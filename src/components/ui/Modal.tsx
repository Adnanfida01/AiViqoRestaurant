import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#1B1B2F]/45 p-0 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`animate-modal-in flex max-h-[92dvh] w-full ${maxWidthClass} flex-col rounded-t-[28px] bg-white shadow-2xl sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#E3E1F0] sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4 border-b border-[#EAE9F4] px-5 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3 className="truncate font-display text-base font-bold text-[#1B1B2F] sm:text-lg">
              {title}
            </h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#5F627A]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="btn-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F4FC] text-[#1B1B2F] hover:bg-[#EAE7FD]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-safe sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
};
