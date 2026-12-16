import { Circle } from "lucide-react";

const statusStyles = {
  up: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  down: "bg-rose-50 text-rose-700 ring-rose-600/15",
  unknown: "bg-slate-100 text-slate-600 ring-slate-500/15",
};

const statusLabels = {
  up: "Operational",
  down: "Down",
  unknown: "No data",
};

export default function StatusBadge({ status = "unknown" }) {
  const normalizedStatus = statusStyles[status] ? status : "unknown";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[normalizedStatus]}`}
    >
      <Circle
        size={7}
        fill="currentColor"
        strokeWidth={0}
        aria-hidden="true"
      />
      {statusLabels[normalizedStatus]}
    </span>
  );
}
