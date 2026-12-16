import {
  ArrowUpRight,
  ExternalLink,
  LoaderCircle,
  Pencil,
  Play,
  Power,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { formatDate, formatDuration, getHostname } from "../utils/format.js";
import StatusBadge from "./StatusBadge.jsx";

function ActionButton({ label, onClick, children, danger = false, disabled }) {
  return (
    <button
      aria-label={label}
      className={`rounded-lg p-2 transition disabled:cursor-not-allowed disabled:opacity-50 ${
        danger
          ? "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      }`}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

export default function MonitorTable({
  monitors,
  historyById,
  checkingIds,
  onCheck,
  onDelete,
  onEdit,
  onOpen,
  onToggle,
  updatingIds,
  deletingIds,
  hasFilters,
}) {
  if (monitors.length === 0) {
    return (
      <div className="px-6 py-14 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          {hasFilters ? <Search size={21} /> : <Power size={21} />}
        </div>
        <h3 className="mt-4 text-sm font-semibold text-slate-800">
          {hasFilters ? "No matching monitors" : "No monitors yet"}
        </h3>
        <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
          {hasFilters
            ? "Try a different search term or status filter."
            : "Add a website to start collecting real health and performance data."}
        </p>
      </div>
    );
  }

  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[790px] border-collapse text-left">
        <thead>
          <tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            <th className="px-5 py-3.5">Monitor</th>
            <th className="px-4 py-3.5">Status</th>
            <th className="px-4 py-3.5">Uptime · latest 100</th>
            <th className="px-4 py-3.5">Response</th>
            <th className="px-4 py-3.5">Last checked</th>
            <th className="px-4 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {monitors.map((monitor) => {
            const checks = historyById[monitor._id]?.checks || [];
            const uptime =
              checks.length > 0
                ? `${(
                    (checks.filter((check) => check.status === "up").length /
                      checks.length) *
                    100
                  ).toFixed(2)}%`
                : "—";
            const latestResponse = checks.find(
              (check) => Number.isFinite(check.responseTimeMs),
            );
            const isChecking = checkingIds.has(monitor._id);
            const isUpdating = updatingIds.has(monitor._id);
            const isDeleting = deletingIds.has(monitor._id);

            return (
              <tr
                className="group transition hover:bg-slate-50/80"
                key={monitor._id}
              >
                <td className="px-5 py-4">
                  <button
                    className="flex max-w-[310px] items-center gap-3 text-left"
                    onClick={() => onOpen(monitor)}
                    type="button"
                  >
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                        monitor.currentStatus === "up"
                          ? "bg-emerald-50 text-emerald-700"
                          : monitor.currentStatus === "down"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {getHostname(monitor.url).charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-800 group-hover:text-blue-700">
                        {monitor.name}
                        <ArrowUpRight
                          className="shrink-0 opacity-0 transition group-hover:opacity-100"
                          size={13}
                        />
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-400">
                        <ExternalLink size={11} />
                        {monitor.url}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-col items-start gap-1.5">
                    <StatusBadge status={monitor.currentStatus} />
                    {isChecking && (
                      <span className="text-[10px] font-medium text-blue-600">
                        Checking…
                      </span>
                    )}
                    {!monitor.isActive && (
                      <span className="text-[10px] font-medium text-slate-400">
                        Paused
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <span className="text-sm font-semibold text-slate-700">
                    {uptime}
                  </span>
                  {checks.length > 0 && (
                    <span className="ml-1.5 text-[10px] text-slate-400">
                      ({checks.length})
                    </span>
                  )}
                  {checks.length > 0 && (
                    <div
                      aria-label={`Latest ${Math.min(checks.length, 20)} check outcomes`}
                      className="mt-2 flex items-center gap-1"
                      role="img"
                    >
                      {checks.slice(0, 20).reverse().map((check) => (
                        <span
                          className={`h-1.5 min-w-1 flex-1 rounded-full ${
                            check.status === "up"
                              ? "bg-emerald-400"
                              : "bg-rose-400"
                          }`}
                          key={check._id}
                          title={`${check.status === "up" ? "Successful" : "Failed"} check · ${formatDate(check.checkedAt)}`}
                        />
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-4 py-4 text-sm font-medium text-slate-600">
                  {formatDuration(latestResponse?.responseTimeMs)}
                </td>
                <td className="px-4 py-4 text-xs text-slate-500">
                  {formatDate(monitor.lastCheckedAt)}
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center justify-end gap-0.5">
                    <ActionButton
                      disabled={isChecking}
                      label={isChecking ? "Check running" : "Check now"}
                      onClick={() => onCheck(monitor)}
                    >
                      {isChecking ? (
                        <LoaderCircle className="animate-spin" size={16} />
                      ) : (
                        <RefreshCw size={16} />
                      )}
                    </ActionButton>
                    <ActionButton
                      disabled={isUpdating}
                      label={
                        isUpdating
                          ? "Updating monitoring"
                          : monitor.isActive
                            ? "Pause monitoring"
                            : "Enable monitoring"
                      }
                      onClick={() => onToggle(monitor)}
                    >
                      {isUpdating ? (
                        <LoaderCircle className="animate-spin" size={16} />
                      ) : monitor.isActive ? (
                        <Power size={16} />
                      ) : (
                        <Play size={16} />
                      )}
                    </ActionButton>
                    <ActionButton label="Edit monitor" onClick={() => onEdit(monitor)}>
                      <Pencil size={16} />
                    </ActionButton>
                    <ActionButton
                      danger
                      disabled={isDeleting}
                      label="Delete monitor"
                      onClick={() => onDelete(monitor)}
                    >
                      {isDeleting ? (
                        <LoaderCircle className="animate-spin" size={16} />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </ActionButton>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
