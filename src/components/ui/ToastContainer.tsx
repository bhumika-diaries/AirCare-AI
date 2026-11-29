import { CheckCircle2, Info, X, AlertCircle } from 'lucide-react';
import type { ToastMessage } from '../../types/aircare';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'error'
              ? AlertCircle
              : Info;
        const accentClass =
          toast.variant === 'success'
            ? 'text-[#174C3A] dark:text-[#A7C9AE]'
            : toast.variant === 'error'
              ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
              : 'text-[#2E5B4C] dark:text-[#C0DAC5]';

        return (
          <div
            key={toast.id}
            role="status"
            className="flex items-start gap-3 p-4 rounded-xl bg-white dark:bg-[#16231E] border border-[#D8E0D7] dark:border-[#273B33] shadow-lg"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${accentClass}`} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]">
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-[#55655D] dark:text-[#9CB0A5] mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-[#64756D] hover:text-[#24312B] dark:hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
