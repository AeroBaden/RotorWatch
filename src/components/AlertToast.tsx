import type { CSSProperties } from 'react';
import type { AlertToast as AlertToastType } from '../types';
import { CATEGORY_META } from '../lib/categories';
import { BellIcon, CloseIcon } from './Icons';

interface AlertToastProps {
  toast: AlertToastType | null;
  onView: () => void;
  onDismiss: () => void;
}

export function AlertToast({ toast, onView, onDismiss }: AlertToastProps) {
  if (!toast) return null;
  const meta = CATEGORY_META[toast.heli.category];
  const style = { '--cat': meta.color, '--glow': meta.glow } as CSSProperties;

  return (
    <div className="alert-toast" style={style} role="alert">
      <div className="alert-toast-icon" aria-hidden="true">
        <BellIcon size={18} />
      </div>
      <div className="alert-toast-text">
        <span className="alert-toast-kicker">Proximity alert · {meta.label}</span>
        <strong>{toast.heli.callsign}</strong>
        <span>{toast.message}</span>
      </div>
      <button type="button" className="alert-toast-view" onClick={onView}>
        View
      </button>
      <button
        type="button"
        className="alert-toast-close"
        onClick={onDismiss}
        aria-label="Dismiss alert"
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
