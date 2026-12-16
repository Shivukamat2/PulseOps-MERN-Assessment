import {
  ArrowLeft,
  CalendarClock,
  CircleAlert,
  Clock3,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useState } from "react";
import {
  formatDate,
  formatDuration,
  formatElapsed,
  formatUptime,
  getHostname,
} from "../utils/format.js";
import StatusBadge from "./StatusBadge.jsx";

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-100 bg-white px-3 py-2.5 shadow-lg">
      <p className="text-xs text-slate-500">{formatDate(label, "Unknown time")}</p>
      <p className="mt-1 text-sm font-bold text-slate-800">
        {formatDuration(payload[0].value)}
      </p>
    </div>
  );
}

export default function MonitorDetail({
  monitor,
  checks,
  incidents,
  loading,
  checking,
  onBack,
  onCheck,
  onEdit,
}) {
  const [incidentFilter, setIncidentFilter] = useState("all");
  const chartData = [...checks]
    .filter((check) => Number.isFinite(check.responseTimeMs))
    .sort((a, b) => new Date(a.checkedAt) - new Date(b.checkedAt))
    .map((check) => ({
      checkedAt: check.checkedAt,
      responseTimeMs: check.responseTimeMs,
      status: check.status,
    }));

  const uptime = formatUptime(checks);
  const averageResponse =
    chartData.length > 0
      ? chartData.reduce((sum, check) => sum + check.responseTimeMs, 0) /
        chartData.length
      : undefined;
  const visibleIncidents = incidents.filter((incident) => {
    if (incidentFilter === "active") {
      return !incident.resolvedAt;
    }
    if (incidentFilter === "resolved") {
      return Boolean(incident.resolvedAt);
    }
    return true;
  });
  const activeIncidentCount = incidents.filter(
    (incident) => !incident.resolvedAt,
  ).length;
  const resolvedIncidentCount = incidents.length - activeIncidentCount;

  return (
    <div className="space-y-6">
      <div>
        <button
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-blue-700"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft size={16} />
          All monitors
        </button>
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-lg font-bold text-blue-700">
              {getHostname(monitor.url).charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="break-all text-2xl font-bold tracking-tight text-slate-900">
                  {monitor.name}
                </h1>
                <StatusBadge status={monitor.currentStatus} />
                {!monitor.isActive && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
                    Paused
                  </span>
                )}
              </div>
              <a
                className="mt-1.5 inline-flex max-w-full items-center gap-1.5 break-all text-sm text-slate-500 hover:text-blue-600"
                href={monitor.url}
                rel="noreferrer"
                target="_blank"
              >
                {monitor.url}
                <ExternalLink className="shrink-0" size={13} />
              </a>
              {monitor.description && (
                <p className="mt-2 text-sm text-slate-500">
                  {monitor.description}
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
              onClick={onEdit}
              type="button"
            >
              <Settings2 size={16} />
              Edit
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
              disabled={checking}
              onClick={onCheck}
              type="button"
            >
              {checking ? (
                <LoaderCircle className="animate-spin" size={16} />
              ) : (
                <RefreshCw size={16} />
              )}
              Check now
            </button>
          </div>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ShieldCheck className="text-emerald-500" size={16} />
            Estimated uptime
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">{uptime}</p>
          <p className="mt-1 text-xs text-slate-400">
            {checks.length
              ? `From the latest ${checks.length} recorded checks`
              : "No recorded checks yet"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Clock3 className="text-blue-500" size={16} />
            Average response
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {formatDuration(averageResponse)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {chartData.length ? `${chartData.length} measured responses` : "No measurements yet"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CalendarClock className="text-violet-500" size={16} />
            Last checked
          </div>
          <p className="mt-3 text-base font-bold text-slate-900">
            {formatDate(monitor.lastCheckedAt)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Every {monitor.intervalSec} seconds
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <CircleAlert className="text-amber-500" size={16} />
            Recorded incidents
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {incidents.length}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Latest {incidents.length} incidents
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Response time
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Values from recorded health checks, newest sample shown last.
            </p>
          </div>
          <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700">
            {chartData.length} samples
          </span>
        </div>
        <div className="mt-5 h-[260px] w-full">
          {chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">
              Response time will appear after a check has been recorded.
            </div>
          ) : (
            <ResponsiveContainer height="100%" width="100%">
              <AreaChart data={chartData} margin={{ left: 0, right: 12, top: 8 }}>
                <defs>
                  <linearGradient id="responseGradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#edf1f7"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  axisLine={false}
                  dataKey="checkedAt"
                  tickFormatter={(value) => {
                    const date = new Date(value);
                    return Number.isNaN(date.getTime())
                      ? ""
                      : date.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        });
                  }}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickLine={false}
                  tickMargin={10}
                />
                <YAxis
                  axisLine={false}
                  tick={{ fill: "#94a3b8", fontSize: 11 }}
                  tickLine={false}
                  tickMargin={8}
                  unit=" ms"
                  width={55}
                />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  dataKey="responseTimeMs"
                  fill="url(#responseGradient)"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  type="monotone"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex items-start justify-between px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Check history
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Most recent recorded results
              </p>
            </div>
            {loading && (
              <LoaderCircle className="animate-spin text-slate-400" size={17} />
            )}
          </div>
          <div className="scrollbar-thin max-h-[360px] overflow-auto">
            {checks.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-slate-400">
                No check history is available.
              </p>
            ) : (
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Result</th>
                    <th className="px-3 py-2.5 font-semibold">HTTP</th>
                    <th className="px-3 py-2.5 font-semibold">Response</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checks.map((check) => (
                    <tr key={check._id}>
                      <td className="px-5 py-3">
                        <StatusBadge status={check.status} />
                        {check.error && (
                          <p
                            className="mt-1 max-w-[190px] truncate text-[10px] text-rose-500"
                            title={check.error}
                          >
                            {check.error}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-500">
                        {check.statusCode ?? "—"}
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-slate-600">
                        {formatDuration(check.responseTimeMs)}
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-slate-400">
                        {formatDate(check.checkedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Incident history
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Latest {incidents.length} recorded downtime and recovery events
              </p>
            </div>
            <div
              aria-label="Filter incident history"
              className="flex rounded-lg bg-slate-100 p-1"
              role="group"
            >
              {[
                ["all", `All ${incidents.length}`],
                ["active", `Active ${activeIncidentCount}`],
                ["resolved", `Resolved ${resolvedIncidentCount}`],
              ].map(([filter, label]) => (
                <button
                  aria-pressed={incidentFilter === filter}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                    incidentFilter === filter
                      ? "bg-white text-slate-800 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  key={filter}
                  onClick={() => setIncidentFilter(filter)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="scrollbar-thin max-h-[360px] overflow-auto px-5 pb-4">
            {visibleIncidents.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">
                {incidents.length === 0
                  ? "No incidents have been recorded for this monitor."
                  : `No ${incidentFilter} incidents in the loaded history.`}
              </p>
            ) : (
              <div className="space-y-3">
                {visibleIncidents.map((incident) => (
                  <article
                    className="rounded-xl border border-slate-100 p-4"
                    key={incident._id}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                          <CircleAlert size={16} />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            <span className="break-words">{incident.cause}</span>
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            Started {formatDate(incident.startedAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                          incident.resolvedAt
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {incident.resolvedAt ? "Resolved" : "Ongoing"}
                      </span>
                    </div>
                    {incident.resolvedAt && (
                      <p className="ml-11 mt-2 text-xs text-slate-400">
                        Recovered {formatDate(incident.resolvedAt)}
                      </p>
                    )}
                    <p className="ml-11 mt-1 text-xs text-slate-500">
                      {incident.resolvedAt ? "Duration" : "Ongoing for"}{" "}
                      {formatElapsed(incident.startedAt, incident.resolvedAt)}
                      {!incident.resolvedAt && " and counting"}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
