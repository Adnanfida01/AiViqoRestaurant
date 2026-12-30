import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Keep It',
  tone = 'danger',
  busy = false,
  children,
}) => {
  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} title={title} maxWidthClass="max-w-md">
      <div className="space-y-5">
        <div
          className={`flex items-start gap-3 rounded-2xl p-4 ${
            tone === 'danger' ? 'bg-[#FDECEC] text-[#B42318]' : 'bg-[#EAE7FD] text-[#4E46C6]'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-sm leading-relaxed">{description}</p>
        </div>

        {children}

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="btn-press inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-[#E7E7F2] bg-[#F6F6FB] px-5 text-sm font-semibold text-[#1B1B2F] hover:bg-[#EAE9F4] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`btn-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold text-white disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-[#B42318] hover:bg-[#991B1B]'
                : 'bg-[#7E75E6] hover:bg-[#655BD6]'
            }`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};
