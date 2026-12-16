export default function StatCard({
  label,
  value,
  note,
  icon: Icon,
  accent = "blue",
  tooltip,
}) {
  const accents = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-rose-50 text-rose-600",
    slate: "bg-slate-100 text-slate-600",
    violet: "bg-violet-50 text-violet-600",
  };

  return (
    <article
      aria-label={`${label}: ${value}. ${tooltip || note}`}
      className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
      title={tooltip}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 text-[28px] font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        <span
          aria-hidden="true"
          className={`flex size-10 items-center justify-center rounded-xl ${accents[accent]}`}
        >
          <Icon size={19} />
        </span>
      </div>
      <p className="mt-2 text-xs text-slate-400">{note}</p>
    </article>
  );
}
