import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useEffect } from "react";

const toastStyles = {
  success: {
    icon: CheckCircle2,
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  warning: {
    icon: AlertCircle,
    classes: "border-amber-200 bg-amber-50 text-amber-800",
  },
  error: {
    icon: AlertCircle,
    classes: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) {
      return undefined;
    }

    const timeoutId = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timeoutId);
  }, [onDismiss, toast]);

  if (!toast) {
    return null;
  }

  const { icon: Icon, classes } = toastStyles[toast.type] || toastStyles.error;

  return (
    <div className="fixed right-4 top-4 z-[70] w-[calc(100%-2rem)] max-w-md">
      <div
        aria-live={toast.type === "error" ? "assertive" : "polite"}
        className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${classes}`}
        role={toast.type === "error" ? "alert" : "status"}
      >
        <Icon className="mt-0.5 shrink-0" size={18} />
        <p className="min-w-0 flex-1 text-sm font-medium">{toast.message}</p>
        <button
          aria-label="Dismiss notification"
          className="shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
          onClick={onDismiss}
          type="button"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
