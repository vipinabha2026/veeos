import React, { useEffect } from 'react';
import { CloseIcon } from './Icons';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  accentColor?: string;
  maxWidthClass?: string;
  variant?: 'dialog' | 'drawer';
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  variant = 'dialog',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  if (variant === 'drawer') {
    return (
      <div
        className="fixed inset-0 z-50 flex justify-end bg-[#18191B]/25 p-3 backdrop-blur-[2px]"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cadence-modal-title"
      >
        <div
          className={`flex h-full w-full ${maxWidthClass} flex-col overflow-hidden rounded-[24px] border border-[#E5E7E0] bg-[#FAFBF8] shadow-2xl`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-[#E5E7E0] bg-white px-6 py-4">
            <div>
              <h2
                id="cadence-modal-title"
                className="text-[16px] font-semibold tracking-[-0.01em] text-[#18191B]"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-[12px] text-[#6C6E68]">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7E0] bg-white text-[#6C6E68] transition-colors hover:bg-[#F3F4EE] hover:text-[#18191B]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">{children}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18191B]/25 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cadence-modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} rounded-[24px] border border-[#E5E7E0] bg-[#FAFBF8] shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 rounded-t-[24px] border-b border-[#E5E7E0] bg-white px-6 py-4">
          <div>
            <h2
              id="cadence-modal-title"
              className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#18191B]"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#6C6E68]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7E0] bg-white text-[#6C6E68] transition-colors hover:bg-[#F3F4EE] hover:text-[#18191B]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
