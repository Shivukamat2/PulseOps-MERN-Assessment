import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { performance } from "node:perf_hooks";
import axios from "axios";
import ipaddr from "ipaddr.js";

const DNS_ERROR_CODES = new Set([
  "EAI_AGAIN",
  "EAI_FAIL",
  "EAI_NONAME",
  "ENODATA",
  "ENOTFOUND",
  "ESERVFAIL",
]);

function createCheckError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

export function isPublicIpAddress(address) {
  try {
    return ipaddr.parse(address).range() === "unicast";
  } catch {
    return false;
  }
}

export async function resolveValidatedAddresses(hostname, resolver = lookup) {
  let records;

  try {
    records = await resolver(hostname, { all: true, verbatim: true });
  } catch (error) {
    const wrappedError = createCheckError(
      DNS_ERROR_CODES.has(error?.code) ? error.code : "DNS_RESOLUTION_FAILED",
    );
    wrappedError.cause = error;
    throw wrappedError;
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw createCheckError("DNS_RESOLUTION_FAILED");
  }

  const addresses = records.map(({ address, family }) => ({ address, family }));

  if (addresses.some(({ address }) => !isPublicIpAddress(address))) {
    throw createCheckError("TARGET_ADDRESS_BLOCKED");
  }

  return addresses;
}

export function createPinnedLookup(addressRecord) {
  return (hostname, options, callback) => {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }

    const record = {
      address: addressRecord.address,
      family: addressRecord.family,
    };

    if (options?.all) {
      callback(null, [record]);
    } else {
      callback(null, record.address, record.family);
    }
  };
}

export function createPinnedAgent(protocol, addressRecord) {
  const options = {
    keepAlive: false,
    lookup: createPinnedLookup(addressRecord),
  };
  const agent =
    protocol === "https:" ? new https.Agent(options) : new http.Agent(options);

  return {
    agent,
    destroy: () => agent.destroy(),
  };
}

function safeFailureReason(error, timedOut) {
  if (timedOut || error?.code === "CHECK_TIMEOUT" || error?.code === "ETIMEDOUT") {
    return "Health check timed out.";
  }

  if (error?.code === "TARGET_ADDRESS_BLOCKED") {
    return "Target resolves to a private or reserved IP address.";
  }

  if (error?.code === "INVALID_TARGET") {
    return "Target URL must use HTTP or HTTPS and contain no credentials.";
  }

  const causeCode = error?.cause?.code;
  if (
    DNS_ERROR_CODES.has(error?.code) ||
    DNS_ERROR_CODES.has(causeCode) ||
    error?.code === "DNS_RESOLUTION_FAILED"
  ) {
    return "DNS resolution failed.";
  }

  return "Health check request failed.";
}

function responseTimeSince(startedAt) {
  return Math.round((performance.now() - startedAt) * 100) / 100;
}

export async function runHttpCheck(
  monitor,
  {
    resolveHost = resolveValidatedAddresses,
    request = (config) => axios.request(config),
    agentFactory = createPinnedAgent,
  } = {},
) {
  const startedAt = performance.now();
  const checkedAt = new Date();
  const timeoutMs = monitor.timeoutMs;
  const abortController = new AbortController();
  let timedOut = false;
  let timeoutHandle;

  const timeoutPromise = new Promise((resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      timedOut = true;
      abortController.abort();
      reject(createCheckError("CHECK_TIMEOUT"));
    }, timeoutMs);
  });

  const executeRequest = async () => {
    let targetUrl;
    try {
      targetUrl = new URL(monitor.url);
    } catch {
      throw createCheckError("INVALID_TARGET");
    }

    if (
      !["http:", "https:"].includes(targetUrl.protocol) ||
      targetUrl.username ||
      targetUrl.password
    ) {
      throw createCheckError("INVALID_TARGET");
    }

    const addresses = await resolveHost(targetUrl.hostname);
    if (abortController.signal.aborted) {
      throw createCheckError("CHECK_TIMEOUT");
    }

    const pinnedAgent = agentFactory(targetUrl.protocol, addresses[0]);

    try {
      const response = await request({
        url: targetUrl.href,
        method: monitor.method,
        timeout: timeoutMs,
        signal: abortController.signal,
        maxRedirects: 0,
        proxy: false,
        responseType: "stream",
        validateStatus: () => true,
        ...(targetUrl.protocol === "https:"
          ? { httpsAgent: pinnedAgent.agent }
          : { httpAgent: pinnedAgent.agent }),
      });

      if (typeof response.data?.destroy === "function") {
        response.data.destroy();
      }

      const status = response.status === monitor.expectedStatus ? "up" : "down";
      return {
        monitorId: monitor._id,
        status,
        statusCode: response.status,
        responseTimeMs: responseTimeSince(startedAt),
        error:
          status === "up"
            ? null
            : `Expected HTTP ${monitor.expectedStatus}; received ${response.status}.`,
        checkedAt,
      };
    } finally {
      pinnedAgent.destroy();
    }
  };

  try {
    return await Promise.race([executeRequest(), timeoutPromise]);
  } catch (error) {
    return {
      monitorId: monitor._id,
      status: "down",
      statusCode: null,
      responseTimeMs: responseTimeSince(startedAt),
      error: safeFailureReason(error, timedOut),
      checkedAt,
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
