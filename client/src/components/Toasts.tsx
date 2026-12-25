import React from 'react';
import { CheckCircle2, AlertCircle, Info, Gamepad2, X } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastsProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const Toasts: React.FC<ToastsProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto rounded-2xl p-3.5 border backdrop-blur-xl shadow-2xl flex items-start gap-3 transition ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-400/35 text-emerald-100'
              : toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-400/35 text-rose-100'
              : toast.type === 'invite'
              ? 'bg-cyan-950/90 border-cyan-400/45 text-cyan-100 shadow-glow'
              : 'bg-slate-900/92 border-white/15 text-slate-100'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-cyan-400" />}
            {toast.type === 'invite' && <Gamepad2 className="w-4 h-4 text-cyan-300" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold">{toast.title}</div>
            {toast.subtitle && (
              <div className="text-[11px] opacity-80 mt-0.5">{toast.subtitle}</div>
            )}
          </div>
          <button
            onClick={() => onDismiss(toast.id)}
            className="opacity-60 hover:opacity-100 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
