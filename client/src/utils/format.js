export function formatDate(value, fallback = "Not checked yet") {
  if (!value) {
    return fallback;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatRelativeTime(value) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

  if (Math.abs(seconds) < 60) {
    return formatter.format(seconds, "second");
  }
  if (Math.abs(seconds) < 3600) {
    return formatter.format(Math.round(seconds / 60), "minute");
  }
  if (Math.abs(seconds) < 86400) {
    return formatter.format(Math.round(seconds / 3600), "hour");
  }
  return formatter.format(Math.round(seconds / 86400), "day");
}

export function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds)) {
    return "—";
  }

  return `${Math.round(milliseconds)} ms`;
}

export function formatElapsed(start, end = Date.now()) {
  const startTime = new Date(start).getTime();
  const endTime = end === null ? Date.now() : new Date(end).getTime();
  if (
    Number.isNaN(startTime) ||
    Number.isNaN(endTime) ||
    endTime < startTime
  ) {
    return "—";
  }

  let seconds = Math.floor((endTime - startTime) / 1000);
  const days = Math.floor(seconds / 86400);
  seconds %= 86400;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  seconds %= 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

export function formatUptime(checks) {
  if (!Array.isArray(checks) || checks.length === 0) {
    return "—";
  }

  const upCount = checks.filter((check) => check.status === "up").length;
  return `${((upCount / checks.length) * 100).toFixed(2)}%`;
}

export function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url || "Unknown website";
  }
}
