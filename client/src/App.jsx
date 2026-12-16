import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock3,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createMonitor,
  deleteMonitor,
  fetchCheckHistory,
  fetchIncidentHistory,
  fetchMonitors,
  runManualCheck,
  updateMonitor,
} from "./api/monitors.js";
import { getErrorMessage as formatApiError } from "./api/client.js";
import MonitorForm from "./components/MonitorForm.jsx";
import MonitorTable from "./components/MonitorTable.jsx";
import Sidebar from "./components/Sidebar.jsx";
import StatCard from "./components/StatCard.jsx";
import ConfirmDialog from "./components/ConfirmDialog.jsx";
import Toast from "./components/Toast.jsx";
import {
  formatDate,
  formatDuration,
  formatElapsed,
  formatUptime,
} from "./utils/format.js";
import { adjustMonitorTotal as adjustPaginationTotal } from "./utils/metrics.js";

const REFRESH_INTERVAL_MS = 15_000;
const HISTORY_LIMIT = 100;
const LIST_LIMIT = 100;
const HISTORY_CONCURRENCY = 8;
const MonitorDetail = lazy(() => import("./components/MonitorDetail.jsx"));

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      if (currentIndex >= items.length) {
        return;
      }

      results[currentIndex] = await callback(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(concurrency, items.length) },
      () => worker(),
    ),
  );
  return results;
}

function PageHeader({ onAdd, onRefresh, refreshing, detail = false }) {
  return (
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="mb-1 text-xs font-medium text-slate-400">
          Workspace <span className="px-1 text-slate-300">/</span>{" "}
          {detail ? "Monitor details" : "Overview"}
        </p>
        <h1 className="text-[26px] font-bold tracking-tight text-slate-900">
          {detail ? "Monitor details" : "Service overview"}
        </h1>
      </div>
      <div className="flex items-center gap-2">
        <button
          aria-label="Refresh dashboard data"
          className="flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:bg-slate-50 hover:text-slate-800"
          disabled={refreshing}
          onClick={onRefresh}
          title="Refresh now"
          type="button"
        >
          <RefreshCw
            className={refreshing ? "animate-spin" : ""}
            size={17}
          />
        </button>
        {!detail && (
          <button
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
            onClick={onAdd}
            type="button"
          >
            <Plus size={17} />
            <span className="hidden sm:inline">Add monitor</span>
            <span className="sm:hidden">Add</span>
          </button>
        )}
      </div>
    </header>
  );
}

function RecentIncidents({ incidents, onOpenMonitor }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
      <div className="flex items-start justify-between px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Recent incidents</h2>
          <p className="mt-1 text-xs text-slate-400">
            Latest recorded downtime events
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">
          {incidents.length}
        </span>
      </div>
      {incidents.length === 0 ? (
        <div className="px-5 pb-7 pt-4 text-center">
          <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CircleCheck size={19} />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No incidents in available history
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Recorded incident activity will appear here when available.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {incidents.slice(0, 5).map(({ incident, monitor }) => (
            <button
              className="flex w-full items-start gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50"
              key={incident._id}
              onClick={() => onOpenMonitor(monitor)}
              type="button"
            >
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <AlertCircle size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-700">
                  {monitor.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-400">
                  {incident.cause}
                </span>
                <span className="mt-1.5 block text-[11px] text-slate-400">
                  {formatDate(incident.startedAt)}
                </span>
                <span className="mt-1 block text-[11px] text-slate-500">
                  {incident.resolvedAt ? "Duration" : "Ongoing for"}{" "}
                  {formatElapsed(incident.startedAt, incident.resolvedAt)}
                  {!incident.resolvedAt && " and counting"}
                </span>
              </span>
              <span
                className={`mt-1 shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                  incident.resolvedAt
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {incident.resolvedAt ? "Resolved" : "Ongoing"}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-3 px-5 py-5">
      {[0, 1, 2].map((row) => (
        <div className="flex animate-pulse items-center gap-4" key={row}>
          <div className="size-9 rounded-xl bg-slate-100" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-36 rounded bg-slate-100" />
            <div className="h-2.5 w-56 max-w-full rounded bg-slate-100" />
          </div>
          <div className="h-6 w-20 rounded-full bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

function App() {
  const [monitors, setMonitors] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [historyById, setHistoryById] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [historyWarning, setHistoryWarning] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [formMonitor, setFormMonitor] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [checkingIds, setCheckingIds] = useState(() => new Set());
  const [updatingIds, setUpdatingIds] = useState(() => new Set());
  const [deletingIds, setDeletingIds] = useState(() => new Set());
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [toast, setToast] = useState(null);
  const [activeSection, setActiveSection] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [sortDirection, setSortDirection] = useState("asc");
  const refreshPromise = useRef(null);
  const refreshQueued = useRef(false);
  const isMounted = useRef(true);
  const toastSequence = useRef(0);

  function showToast(type, message) {
    toastSequence.current += 1;
    setToast({ id: toastSequence.current, type, message });
  }

  function adjustMonitorTotal(amount) {
    setPagination((current) => adjustPaginationTotal(current, amount));
  }

  const dismissToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(async ({ showLoading = false } = {}) => {
    if (refreshPromise.current) {
      refreshQueued.current = true;
      const currentResult = await refreshPromise.current;
      if (refreshQueued.current && isMounted.current) {
        refreshQueued.current = false;
        return refresh({ showLoading });
      }
      return currentResult;
    }

    if (showLoading && isMounted.current) {
      setLoading(true);
    } else if (isMounted.current) {
      setRefreshing(true);
    }

    const operation = (async () => {
      try {
        const firstPage = await fetchMonitors({ page: 1, limit: LIST_LIMIT });
        const totalPages = Math.max(1, firstPage.pagination?.totalPages || 1);
        const additionalPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            fetchMonitors({ page: index + 2, limit: LIST_LIMIT }),
          ),
        );
        const allMonitors = [
          ...(firstPage.data || []),
          ...additionalPages.flatMap((page) => page.data || []),
        ];

        if (!isMounted.current) {
          return;
        }

        setMonitors(allMonitors);
        setPagination(firstPage.pagination || null);
        setLoadError("");

        let failedHistoryCount = 0;
        const historyResults = await mapWithConcurrency(
          allMonitors,
          HISTORY_CONCURRENCY,
          async (monitor) => {
            const [checkResult, incidentResult] = await Promise.allSettled([
              fetchCheckHistory(monitor._id, {
                page: 1,
                limit: HISTORY_LIMIT,
              }),
              fetchIncidentHistory(monitor._id, {
                page: 1,
                limit: HISTORY_LIMIT,
              }),
            ]);

            if (
              checkResult.status === "rejected" ||
              incidentResult.status === "rejected"
            ) {
              failedHistoryCount += 1;
            }

            return [
              monitor._id,
              {
                checks:
                  checkResult.status === "fulfilled"
                    ? checkResult.value.data || []
                    : undefined,
                incidents:
                  incidentResult.status === "fulfilled"
                    ? incidentResult.value.data || []
                    : undefined,
              },
            ];
          },
        );

        if (!isMounted.current) {
          return;
        }

        const activeMonitorIds = new Set(allMonitors.map((monitor) => monitor._id));
        setHistoryById((current) => {
          const next = Object.fromEntries(
            Object.entries(current).filter(([monitorId]) =>
              activeMonitorIds.has(monitorId),
            ),
          );
          for (const [monitorId, history] of historyResults) {
            const previous = current[monitorId] || {
              checks: [],
              incidents: [],
            };
            next[monitorId] = {
              checks: history.checks ?? previous.checks,
              incidents: history.incidents ?? previous.incidents,
            };
          }
          return next;
        });
        setHistoryWarning(
          failedHistoryCount
            ? `History could not be loaded for ${failedHistoryCount} monitor${failedHistoryCount === 1 ? "" : "s"}.`
            : "",
        );
        setLastUpdated(new Date());
        return true;
      } catch (error) {
        if (isMounted.current) {
          setLoadError(formatApiError(error));
        }
        return false;
      } finally {
        if (isMounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
        refreshPromise.current = null;
      }
    })();

    refreshPromise.current = operation;
    return operation;
  }, []);

  useEffect(() => {
    isMounted.current = true;
    void refresh({ showLoading: true });

    const intervalId = window.setInterval(
      () => void refresh(),
      REFRESH_INTERVAL_MS,
    );

    return () => {
      isMounted.current = false;
      window.clearInterval(intervalId);
    };
  }, [refresh]);

  const selectedMonitor = monitors.find(
    (monitor) => monitor._id === selectedId,
  );
  const selectedHistory = selectedId
    ? historyById[selectedId] || { checks: [], incidents: [] }
    : null;

  const recentIncidents = useMemo(
    () =>
      monitors
        .flatMap((monitor) =>
          (historyById[monitor._id]?.incidents || []).map((incident) => ({
            incident,
            monitor,
          })),
        )
        .sort(
          (a, b) =>
            new Date(b.incident.startedAt) - new Date(a.incident.startedAt),
        ),
    [historyById, monitors],
  );

  const checks = useMemo(
    () => Object.values(historyById).flatMap((history) => history.checks),
    [historyById],
  );
  const measuredResponses = checks
    .map((check) => check.responseTimeMs)
    .filter(Number.isFinite);
  const estimatedUptime = formatUptime(checks);
  const averageResponse =
    measuredResponses.length > 0
      ? measuredResponses.reduce((total, value) => total + value, 0) /
        measuredResponses.length
      : undefined;
  const onlineCount = monitors.filter(
    (monitor) => monitor.currentStatus === "up",
  ).length;
  const offlineCount = monitors.filter(
    (monitor) => monitor.currentStatus === "down",
  ).length;
  const unknownCount = monitors.filter(
    (monitor) => !["up", "down"].includes(monitor.currentStatus),
  ).length;

  const displayedMonitors = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    const filtered = monitors.filter((monitor) => {
      const matchesQuery =
        !query ||
        [monitor.name, monitor.url, monitor.description]
          .filter(Boolean)
          .some((value) => value.toLocaleLowerCase().includes(query));
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "paused"
          ? !monitor.isActive
          : (monitor.currentStatus || "unknown") === statusFilter);
      return matchesQuery && matchesStatus;
    });

    const statusRank = { up: 0, down: 1, unknown: 2 };
    const responseFor = (monitor) =>
      (historyById[monitor._id]?.checks || []).find((check) =>
        Number.isFinite(check.responseTimeMs),
      )?.responseTimeMs;

    filtered.sort((left, right) => {
      let comparison = 0;
      if (sortBy === "name") {
        comparison = left.name.localeCompare(right.name);
      } else if (sortBy === "status") {
        comparison =
          (statusRank[left.currentStatus] ?? statusRank.unknown) -
          (statusRank[right.currentStatus] ?? statusRank.unknown);
      } else {
        const leftResponse = responseFor(left);
        const rightResponse = responseFor(right);
        if (leftResponse === undefined && rightResponse !== undefined) {
          return 1;
        }
        if (rightResponse === undefined && leftResponse !== undefined) {
          return -1;
        }
        comparison = (leftResponse ?? 0) - (rightResponse ?? 0);
      }

      return sortDirection === "asc" ? comparison : -comparison;
    });
    return filtered;
  }, [historyById, monitors, searchTerm, sortBy, sortDirection, statusFilter]);

  async function saveMonitor(payload) {
    setSaving(true);
    setFormError("");
    try {
      if (formMonitor) {
        const updated = await updateMonitor(formMonitor._id, payload);
        setMonitors((current) =>
          current.map((monitor) =>
            monitor._id === updated._id ? updated : monitor,
          ),
        );
        showToast("success", `Monitor "${updated.name}" was updated.`);
      } else {
        const created = await createMonitor(payload);
        setMonitors((current) => [created, ...current]);
        adjustMonitorTotal(1);
        showToast("success", `Monitor "${created.name}" was created.`);
      }
      setFormOpen(false);
      setFormMonitor(null);
      await refresh();
    } catch (error) {
      setFormError(formatApiError(error));
      showToast("error", formatApiError(error));
      throw error;
    } finally {
      setSaving(false);
    }
  }

  async function checkMonitor(monitor) {
    setCheckingIds((current) => new Set(current).add(monitor._id));
    try {
      const result = await runManualCheck(monitor._id);
      if (!result?.checkResult || !result?.monitor) {
        showToast("error", "The API returned an incomplete health-check result.");
        return;
      }

      setMonitors((current) =>
        current.map((item) =>
          item._id === result.monitor._id ? result.monitor : item,
        ),
      );
      setHistoryById((current) => {
        const history = current[monitor._id] || { checks: [], incidents: [] };
        const checks = [
          result.checkResult,
          ...history.checks.filter(
            (check) => check._id !== result.checkResult._id,
          ),
        ].sort(
          (left, right) =>
            new Date(right.checkedAt) - new Date(left.checkedAt),
        );
        return {
          ...current,
          [monitor._id]: { ...history, checks: checks.slice(0, HISTORY_LIMIT) },
        };
      });
      await refresh();
      showToast(
        result.checkResult.status === "up" ? "success" : "warning",
        result.checkResult.status === "up"
          ? `Check completed: ${monitor.name} is operational.`
          : `Check completed: ${monitor.name} is reporting a failure.`,
      );
    } catch (error) {
      showToast("error", `${monitor.name}: ${formatApiError(error)}`);
    } finally {
      setCheckingIds((current) => {
        const next = new Set(current);
        next.delete(monitor._id);
        return next;
      });
    }
  }

  async function toggleMonitor(monitor) {
    setUpdatingIds((current) => new Set(current).add(monitor._id));
    try {
      const updated = await updateMonitor(monitor._id, {
        isActive: !monitor.isActive,
      });
      setMonitors((current) =>
        current.map((item) => (item._id === updated._id ? updated : item)),
      );
      await refresh();
      showToast(
        "success",
        `Monitoring ${updated.isActive ? "enabled" : "paused"} for "${updated.name}".`,
      );
    } catch (error) {
      showToast("error", formatApiError(error));
    } finally {
      setUpdatingIds((current) => {
        const next = new Set(current);
        next.delete(monitor._id);
        return next;
      });
    }
  }

  function requestDelete(monitor) {
    setDeleteError("");
    setPendingDelete(monitor);
  }

  async function removeMonitor() {
    if (!pendingDelete) {
      return;
    }

    const monitor = pendingDelete;
    setDeletingIds((current) => new Set(current).add(monitor._id));
    setDeleteError("");
    try {
      await deleteMonitor(monitor._id);
      setMonitors((current) =>
        current.filter((item) => item._id !== monitor._id),
      );
      adjustMonitorTotal(-1);
      setHistoryById((current) => {
        const next = { ...current };
        delete next[monitor._id];
        return next;
      });
      if (selectedId === monitor._id) {
        setSelectedId(null);
      }
      setPendingDelete(null);
      await refresh();
      showToast("success", `Monitor "${monitor.name}" was deleted.`);
    } catch (error) {
      setDeleteError(formatApiError(error));
      showToast("error", formatApiError(error));
    } finally {
      setDeletingIds((current) => {
        const next = new Set(current);
        next.delete(monitor._id);
        return next;
      });
    }
  }

  function navigateTo(section) {
    setActiveSection(section);
    if (section === "overview") {
      setSelectedId(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setSelectedId(null);
    window.requestAnimationFrame(() => {
      document
        .getElementById("monitor-management")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openCreateForm() {
    setFormError("");
    setFormMonitor(null);
    setFormOpen(true);
  }

  function openEditForm(monitor) {
    setFormError("");
    setFormMonitor(monitor);
    setFormOpen(true);
  }

  function openMonitor(monitor) {
    setActiveSection("monitoring");
    setSelectedId(monitor._id);
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <Sidebar
        active={activeSection}
        onNavigate={navigateTo}
      />
      <main className="min-h-screen md:ml-[252px]">
        <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-7 sm:py-7 xl:px-9">
          <PageHeader
            detail={Boolean(selectedMonitor)}
            onAdd={openCreateForm}
            onRefresh={() => void refresh()}
            refreshing={refreshing || loading}
          />

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-xs text-slate-500"
              role="status"
            >
              <span
                className={`size-2 rounded-full ${
                  loadError
                    ? "bg-rose-500"
                    : loading
                      ? "bg-amber-400"
                      : "bg-emerald-500"
                }`}
              />
              {loadError
                ? "API connection issue"
                : loading
                  ? "Connecting to API"
                  : "Connected to API"}
              <span className="text-slate-300">·</span>
              Refreshes every 15 seconds
            </div>
            <span className="text-xs text-slate-400">
              {lastUpdated
                ? `Updated ${formatDate(lastUpdated, "just now")}`
                : "Waiting for API data"}
            </span>
          </div>

          {loadError && monitors.length === 0 ? (
            <section className="rounded-2xl border border-rose-200 bg-white px-6 py-14 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <AlertCircle size={22} />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                Could not load PulseOps data
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                {loadError}
              </p>
              <button
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                onClick={() => void refresh({ showLoading: true })}
                type="button"
              >
                <RefreshCw size={15} />
                Try again
              </button>
            </section>
          ) : selectedMonitor ? (
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Loading monitor details…
                </div>
              }
            >
              <MonitorDetail
                checking={checkingIds.has(selectedMonitor._id)}
                checks={selectedHistory?.checks || []}
                incidents={selectedHistory?.incidents || []}
                loading={refreshing}
                monitor={selectedMonitor}
                onBack={() => navigateTo("monitoring")}
                onCheck={() => void checkMonitor(selectedMonitor)}
                onEdit={() => openEditForm(selectedMonitor)}
              />
            </Suspense>
          ) : (
            <>
              {loadError && (
                <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  Refresh failed; showing the last loaded data. {loadError}
                </p>
              )}
              {historyWarning && (
                <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  {historyWarning}
                </p>
              )}

              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                <StatCard
                  accent="blue"
                  icon={Activity}
                  label="Total monitors"
                  tooltip="All monitors returned by the API, including paused and not-yet-checked monitors."
                  note={
                    pagination?.total > monitors.length
                      ? `${monitors.length} loaded of ${pagination.total}`
                      : "Connected websites and APIs"
                  }
                  value={pagination?.total ?? monitors.length}
                />
                <StatCard
                  accent="green"
                  icon={CircleCheck}
                  label="Online"
                  tooltip="Monitors whose latest recorded status is up."
                  note={`${onlineCount} currently operational`}
                  value={onlineCount}
                />
                <StatCard
                  accent="red"
                  icon={CircleX}
                  label="Offline"
                  tooltip="Monitors whose latest recorded status is down."
                  note={`${offlineCount} reporting downtime`}
                  value={offlineCount}
                />
                <StatCard
                  accent="slate"
                  icon={CircleHelp}
                  label="Unknown"
                  tooltip="Monitors with no recognized current check status."
                  note={`${unknownCount} without a current result`}
                  value={unknownCount}
                />
                <StatCard
                  accent="green"
                  icon={CircleCheck}
                  label="Estimated uptime"
                  tooltip="Successful checks divided by all retained samples currently loaded. This is sample-based, not calendar uptime."
                  note={
                    checks.length
                      ? `From ${checks.length} latest recorded checks`
                      : "No recorded checks"
                  }
                  value={estimatedUptime}
                />
                <StatCard
                  accent="violet"
                  icon={Clock3}
                  label="Avg. response"
                  tooltip="Mean of finite response-time measurements from the latest retained checks loaded for each monitor."
                  note={
                    measuredResponses.length
                      ? `Across ${measuredResponses.length} recorded checks`
                      : "No recorded measurements"
                  }
                  value={formatDuration(averageResponse)}
                />
              </section>

              <div className="mt-6 grid items-start gap-6 2xl:grid-cols-[minmax(0,1.8fr)_minmax(320px,0.8fr)]">
                <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.02)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Website monitors
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Live status and recent performance
                      </p>
                    </div>
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                      <label className="relative min-w-0 flex-1 sm:w-56">
                        <Search
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                          size={15}
                        />
                        <input
                          aria-label="Search monitors"
                          className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                          onChange={(event) => setSearchTerm(event.target.value)}
                          placeholder="Search monitors"
                          type="search"
                          value={searchTerm}
                        />
                      </label>
                      <select
                        aria-label="Filter monitors by status"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                        onChange={(event) => setStatusFilter(event.target.value)}
                        value={statusFilter}
                      >
                        <option value="all">All statuses</option>
                        <option value="up">Online</option>
                        <option value="down">Offline</option>
                        <option value="unknown">Unknown</option>
                        <option value="paused">Paused</option>
                      </select>
                      <select
                        aria-label="Sort monitors by"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                        onChange={(event) => setSortBy(event.target.value)}
                        value={sortBy}
                      >
                        <option value="name">Name</option>
                        <option value="status">Status</option>
                        <option value="response">Response time</option>
                      </select>
                      <select
                        aria-label="Sort direction"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-500/10"
                        onChange={(event) =>
                          setSortDirection(event.target.value)
                        }
                        value={sortDirection}
                      >
                        <option value="asc">Ascending</option>
                        <option value="desc">Descending</option>
                      </select>
                    </div>
                  </div>
                  {loading && monitors.length === 0 ? (
                    <LoadingRows />
                  ) : (
                    <>
                      <div
                        className="px-5 pb-3 text-xs text-slate-400"
                        id="monitor-management"
                      >
                        Showing {displayedMonitors.length} of{" "}
                        {pagination?.total ?? monitors.length} monitors
                      </div>
                      <MonitorTable
                        checkingIds={checkingIds}
                        deletingIds={deletingIds}
                        hasFilters={
                          Boolean(searchTerm.trim()) || statusFilter !== "all"
                        }
                        historyById={historyById}
                        monitors={displayedMonitors}
                        onCheck={checkMonitor}
                        onDelete={requestDelete}
                        onEdit={openEditForm}
                        onOpen={openMonitor}
                        onToggle={toggleMonitor}
                        updatingIds={updatingIds}
                      />
                    </>
                  )}
                  {monitors.length > 0 && (
                    <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
                      Uptime is calculated from each monitor&apos;s latest{" "}
                      {HISTORY_LIMIT} retained checks; it is an estimate based on
                      check samples.
                    </div>
                  )}
                </section>
                <RecentIncidents
                  incidents={recentIncidents}
                  onOpenMonitor={openMonitor}
                />
              </div>

              <section className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm">
                    <ArrowUpRight size={17} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Actual monitoring data
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Metrics and incident activity are derived from saved check
                      results in your PulseOps API. No sample values are shown.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                    <ArrowDownRight size={17} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Scheduled checks
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Monitors are checked by the local scheduler. Use Check now
                      to request an immediate result.
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {formOpen && (
        <MonitorForm
          key={formMonitor?._id || "new"}
          monitor={formMonitor}
          onClose={() => {
            setFormOpen(false);
            setFormMonitor(null);
            setFormError("");
          }}
          onSave={saveMonitor}
          onClearServerError={() => setFormError("")}
          saving={saving}
          serverError={formError}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          busy={deletingIds.has(pendingDelete._id)}
          error={deleteError}
          message={`Delete "${pendingDelete.name}" and its stored check and incident history? This cannot be undone.`}
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError("");
          }}
          onConfirm={() => void removeMonitor()}
          title="Delete monitor?"
        />
      )}
      <Toast onDismiss={dismissToast} toast={toast} />
    </div>
  );
}

export default App;
