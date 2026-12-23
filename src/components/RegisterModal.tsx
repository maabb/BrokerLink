import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { RegisterCard } from '@/components/RegisterCard';

export function RegisterModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  function dismiss() {
    // Close while still mounted so the browser restores focus to the opener.
    ref.current?.close();
    onClose();
  }

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-label="Create your account"
      onCancel={dismiss}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-espresso-900/50 backdrop:backdrop-blur-sm"
      onClick={dismiss}
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className="relative w-full max-w-md animate-[fadeIn_0.15s_ease-out] shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={dismiss}
            aria-label="Close"
            className="absolute -top-3 -right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-espresso-700 text-cream-50 shadow-md transition hover:bg-espresso-900"
          >
            <X size={18} />
          </button>
          <RegisterCard onDone={dismiss} />
        </div>
      </div>
    </dialog>
  );
}
