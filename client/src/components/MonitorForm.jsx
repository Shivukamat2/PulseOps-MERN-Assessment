import { AlertCircle, X } from "lucide-react";
import { useEffect, useState } from "react";

const defaultValues = {
  name: "",
  url: "",
  description: "",
  intervalSec: 300,
  timeoutMs: 10000,
  method: "GET",
  expectedStatus: 200,
  isActive: true,
};

function toValues(monitor) {
  if (!monitor) {
    return defaultValues;
  }

  return {
    name: monitor.name || "",
    url: monitor.url || "",
    description: monitor.description || "",
    intervalSec: monitor.intervalSec ?? 300,
    timeoutMs: monitor.timeoutMs ?? 10000,
    method: monitor.method || "GET",
    expectedStatus: monitor.expectedStatus ?? 200,
    isActive: monitor.isActive ?? true,
  };
}

export default function MonitorForm({
  monitor,
  onClose,
  onSave,
  onClearServerError,
  saving,
  serverError = "",
}) {
  const [values, setValues] = useState(() => toValues(monitor));
  const [error, setError] = useState("");

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  function updateField(event) {
    const { name, value, type, checked } = event.target;
    setValues((current) => ({
      ...current,
      [name]:
        type === "checkbox"
          ? checked
          : ["intervalSec", "timeoutMs", "expectedStatus"].includes(name)
            ? Number(value)
            : value,
    }));
    setError("");
    onClearServerError?.();
  }

  async function submit(event) {
    event.preventDefault();
    const name = values.name.trim();

    if (!name) {
      setError("Enter a name for this monitor.");
      return;
    }

    try {
      const url = new URL(values.url.trim());
      if (!["http:", "https:"].includes(url.protocol)) {
        setError("The URL must start with http:// or https://.");
        return;
      }
      if (url.username || url.password) {
        setError("Do not include credentials in a monitor URL.");
        return;
      }
    } catch {
      setError("Enter a valid website URL.");
      return;
    }

    if (
      !Number.isInteger(values.intervalSec) ||
      values.intervalSec < 30 ||
      values.intervalSec > 3600
    ) {
      setError("Check interval must be between 30 and 3600 seconds.");
      return;
    }

    if (
      !Number.isInteger(values.timeoutMs) ||
      values.timeoutMs < 1000 ||
      values.timeoutMs > 30000
    ) {
      setError("Timeout must be between 1000 and 30000 milliseconds.");
      return;
    }

    if (
      !Number.isInteger(values.expectedStatus) ||
      values.expectedStatus < 100 ||
      values.expectedStatus > 599
    ) {
      setError("Expected status code must be between 100 and 599.");
      return;
    }

    try {
      await onSave({
        name,
        url: values.url.trim(),
        description: values.description.trim(),
        intervalSec: values.intervalSec,
        timeoutMs: values.timeoutMs,
        method: values.method,
        expectedStatus: values.expectedStatus,
        ...(monitor ? { isActive: values.isActive } : {}),
      });
    } catch {
      // The parent surfaces API errors through serverError.
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10";
  const labelClass = "text-xs font-semibold text-slate-600";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <section
        aria-labelledby="monitor-form-title"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2
              className="text-lg font-bold text-slate-900"
              id="monitor-form-title"
            >
              {monitor ? "Edit monitor" : "Add a website monitor"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Configure the endpoint PulseOps should check.
            </p>
          </div>
          <button
            aria-label="Close dialog"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            disabled={saving}
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <form className="space-y-4 px-6 py-5" onSubmit={submit}>
          <div>
            <label className={labelClass} htmlFor="monitor-name">
              Monitor name
            </label>
            <input
              autoFocus
              className={inputClass}
              id="monitor-name"
              maxLength={100}
              name="name"
              onChange={updateField}
              placeholder="Production website"
              required
              value={values.name}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="monitor-url">
              Website URL
            </label>
            <input
              className={inputClass}
              id="monitor-url"
              name="url"
              onChange={updateField}
              placeholder="https://example.com/health"
              required
              type="url"
              value={values.url}
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              Use a public HTTP or HTTPS address. Credentials in URLs are not
              allowed.
            </p>
          </div>
          <div>
            <label className={labelClass} htmlFor="monitor-description">
              Description <span className="font-normal text-slate-400">optional</span>
            </label>
            <textarea
              className={`${inputClass} resize-y`}
              id="monitor-description"
              maxLength={500}
              name="description"
              onChange={updateField}
              placeholder="What does this endpoint monitor?"
              rows={2}
              value={values.description}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="monitor-interval">
                Check interval
              </label>
              <div className="relative">
                <input
                  className={`${inputClass} pr-16`}
                  id="monitor-interval"
                  max={3600}
                  min={30}
                  name="intervalSec"
                  onChange={updateField}
                  required
                  type="number"
                  value={values.intervalSec}
                />
                <span className="absolute right-3 top-4 text-xs text-slate-400">
                  seconds
                </span>
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="monitor-timeout">
                Timeout
              </label>
              <div className="relative">
                <input
                  className={`${inputClass} pr-12`}
                  id="monitor-timeout"
                  max={30000}
                  min={1000}
                  name="timeoutMs"
                  onChange={updateField}
                  required
                  type="number"
                  value={values.timeoutMs}
                />
                <span className="absolute right-3 top-4 text-xs text-slate-400">
                  ms
                </span>
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="monitor-method">
                HTTP method
              </label>
              <select
                className={inputClass}
                id="monitor-method"
                name="method"
                onChange={updateField}
                value={values.method}
              >
                <option value="GET">GET</option>
                <option value="HEAD">HEAD</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="monitor-status">
                Expected status code
              </label>
              <input
                className={inputClass}
                id="monitor-status"
                max={599}
                min={100}
                name="expectedStatus"
                onChange={updateField}
                required
                type="number"
                value={values.expectedStatus}
              />
            </div>
          </div>

          {monitor && (
            <label className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
              <span>
                <span className="block text-sm font-semibold text-slate-700">
                  Monitoring enabled
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">
                  Include this monitor in scheduled checks.
                </span>
              </span>
              <input
                checked={values.isActive}
                className="size-4 accent-blue-600"
                name="isActive"
                onChange={updateField}
                type="checkbox"
              />
            </label>
          )}

          {(error || serverError) && (
            <div
              className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-700"
              role="alert"
            >
              <AlertCircle className="mt-0.5 shrink-0" size={16} />
              {error || serverError}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              disabled={saving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              type="submit"
            >
              {saving ? "Saving…" : monitor ? "Save changes" : "Create monitor"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
