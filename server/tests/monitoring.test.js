import assert from "node:assert/strict";
import test from "node:test";
import {
  createPinnedLookup,
  isPublicIpAddress,
  resolveValidatedAddresses,
  runHttpCheck,
} from "../src/services/httpCheck.service.js";
import {
  createCheckRunner,
  getConsecutiveFailureCount,
  shouldOpenIncident,
  shouldResolveIncident,
} from "../src/services/monitoring.service.js";
import {
  createMonitorSchema,
  listMonitorsQuerySchema,
  monitorIdParamsSchema,
  updateMonitorSchema,
} from "../src/validators/monitor.validator.js";
import monitorRouter from "../src/routes/monitor.routes.js";

const publicAddress = { address: "8.8.8.8", family: 4 };

test("public IP validation rejects local, private, reserved, and mapped addresses", () => {
  assert.equal(isPublicIpAddress("8.8.8.8"), true);
  assert.equal(isPublicIpAddress("2606:4700:4700::1111"), true);

  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.1.1",
    "224.0.0.1",
    "192.0.2.1",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPublicIpAddress(address), false, `${address} should be blocked`);
  }
});

test("DNS validation checks every answer and rejects mixed public/private records", async () => {
  const resolved = await resolveValidatedAddresses(
    "monitor.example",
    async (hostname, options) => {
      assert.equal(hostname, "monitor.example");
      assert.deepEqual(options, { all: true, verbatim: true });
      return [publicAddress, { address: "1.1.1.1", family: 4 }];
    },
  );
  assert.deepEqual(resolved, [publicAddress, { address: "1.1.1.1", family: 4 }]);

  await assert.rejects(
    resolveValidatedAddresses("mixed.example", async () => [
      publicAddress,
      { address: "10.1.2.3", family: 4 },
    ]),
    (error) => error.code === "TARGET_ADDRESS_BLOCKED",
  );
});

test("pinned lookup returns only the validated address in both callback modes", async () => {
  const pinnedLookup = createPinnedLookup(publicAddress);

  const allResults = await new Promise((resolve, reject) => {
    pinnedLookup("monitor.example", { all: true }, (error, addresses) => {
      if (error) {
        reject(error);
      } else {
        resolve(addresses);
      }
    });
  });
  assert.deepEqual(allResults, [publicAddress]);

  const singleResult = await new Promise((resolve, reject) => {
    pinnedLookup("monitor.example", (error, address, family) => {
      if (error) {
        reject(error);
      } else {
        resolve({ address, family });
      }
    });
  });
  assert.deepEqual(singleResult, publicAddress);
});

test("HTTP check pins the agent, disables redirects/proxies, and measures expected status", async () => {
  let requestConfig;
  let agentDestroyed = false;
  let responseBodyDestroyed = false;

  const result = await runHttpCheck(
    {
      _id: "monitor-id",
      url: "https://monitor.example/health",
      method: "HEAD",
      timeoutMs: 2000,
      expectedStatus: 204,
    },
    {
      resolveHost: async () => [publicAddress],
      agentFactory: (protocol, address) => {
        assert.equal(protocol, "https:");
        assert.deepEqual(address, publicAddress);
        return {
          agent: { pinned: true },
          destroy() {
            agentDestroyed = true;
          },
        };
      },
      request: async (config) => {
        requestConfig = config;
        return {
          status: 204,
          data: {
            destroy() {
              responseBodyDestroyed = true;
            },
          },
        };
      },
    },
  );

  assert.equal(result.status, "up");
  assert.equal(result.statusCode, 204);
  assert.equal(typeof result.responseTimeMs, "number");
  assert.equal(requestConfig.method, "HEAD");
  assert.equal(requestConfig.maxRedirects, 0);
  assert.equal(requestConfig.proxy, false);
  assert.equal(requestConfig.timeout, 2000);
  assert.equal(requestConfig.responseType, "stream");
  assert.deepEqual(requestConfig.httpsAgent, { pinned: true });
  assert.equal(agentDestroyed, true);
  assert.equal(responseBodyDestroyed, true);
});

test("redirect responses are recorded as down without following the redirect", async () => {
  let requestCount = 0;
  const result = await runHttpCheck(
    {
      _id: "monitor-id",
      url: "https://monitor.example/health",
      method: "GET",
      timeoutMs: 1000,
      expectedStatus: 200,
    },
    {
      resolveHost: async () => [publicAddress],
      agentFactory: () => ({ agent: {}, destroy() {} }),
      request: async (config) => {
        requestCount += 1;
        assert.equal(config.maxRedirects, 0);
        return { status: 302, data: null };
      },
    },
  );

  assert.equal(requestCount, 1);
  assert.equal(result.status, "down");
  assert.equal(result.statusCode, 302);
  assert.match(result.error, /Expected HTTP 200/);
});

test("unsafe URLs and timed-out checks fail without exposing raw errors", async () => {
  let resolveCalls = 0;
  const unsafeResult = await runHttpCheck(
    {
      _id: "monitor-id",
      url: "https://user:password@monitor.example/health",
      method: "GET",
      timeoutMs: 1000,
      expectedStatus: 200,
    },
    {
      resolveHost: async () => {
        resolveCalls += 1;
        return [publicAddress];
      },
      request: async () => assert.fail("unsafe URL must not be requested"),
    },
  );
  assert.equal(unsafeResult.status, "down");
  assert.equal(unsafeResult.error, "Target URL must use HTTP or HTTPS and contain no credentials.");
  assert.equal(resolveCalls, 0);

  const timeoutResult = await runHttpCheck(
    {
      _id: "monitor-id",
      url: "https://monitor.example/health",
      method: "GET",
      timeoutMs: 20,
      expectedStatus: 200,
    },
    {
      resolveHost: async () => [publicAddress],
      agentFactory: () => ({ agent: {}, destroy() {} }),
      request: ({ signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => reject(Object.assign(new Error("private diagnostic"), { code: "ERR_CANCELED" })),
            { once: true },
          );
        }),
    },
  );

  assert.equal(timeoutResult.status, "down");
  assert.equal(timeoutResult.error, "Health check timed out.");
});

test("monitor validators enforce HTTP(S), safe methods, strict fields, and page limits", () => {
  const validMonitor = {
    name: "Example",
    url: "https://example.com/health",
    method: "GET",
  };
  assert.equal(createMonitorSchema.safeParse(validMonitor).success, true);
  assert.equal(
    createMonitorSchema.safeParse({ ...validMonitor, url: "ftp://example.com" }).success,
    false,
  );
  assert.equal(
    createMonitorSchema.safeParse({
      ...validMonitor,
      url: "https://user:pass@example.com",
    }).success,
    false,
  );
  assert.equal(
    createMonitorSchema.safeParse({ ...validMonitor, method: "DELETE" }).success,
    false,
  );
  assert.equal(
    createMonitorSchema.safeParse({ ...validMonitor, currentStatus: "up" }).success,
    false,
  );
  assert.equal(
    updateMonitorSchema.safeParse({ nextCheckAt: new Date().toISOString() }).success,
    false,
  );
  assert.deepEqual(listMonitorsQuerySchema.parse({}), { page: 1, limit: 20 });
  assert.equal(listMonitorsQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(
    monitorIdParamsSchema.safeParse({ id: "0123456789abcdef01234567" }).success,
    true,
  );
  assert.equal(
    monitorIdParamsSchema.safeParse({ id: "not-an-object-id" }).success,
    false,
  );
});

test("manual check and history endpoints are registered on the monitor router", () => {
  const registeredRoutes = monitorRouter.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }));

  assert.ok(
    registeredRoutes.some(
      (route) => route.path === "/:id/check" && route.methods.includes("post"),
    ),
  );
  assert.ok(
    registeredRoutes.some(
      (route) =>
        route.path === "/:id/checks" && route.methods.includes("get"),
    ),
  );
  assert.ok(
    registeredRoutes.some(
      (route) =>
        route.path === "/:id/incidents" && route.methods.includes("get"),
    ),
  );
});

test("failure policy opens after two failures and resets/resolves on success", () => {
  const afterFirstFailure = getConsecutiveFailureCount(
    { consecutiveFailures: 0 },
    "down",
  );
  assert.equal(afterFirstFailure, 1);
  assert.equal(shouldOpenIncident("down", afterFirstFailure), false);

  const afterSecondFailure = getConsecutiveFailureCount(
    { consecutiveFailures: afterFirstFailure },
    "down",
  );
  assert.equal(afterSecondFailure, 2);
  assert.equal(shouldOpenIncident("down", afterSecondFailure), true);

  assert.equal(getConsecutiveFailureCount({ consecutiveFailures: 2 }, "up"), 0);
  assert.equal(shouldResolveIncident("up"), true);
});

test("check runner deduplicates same-monitor work and enforces a concurrency cap", async () => {
  let releaseTask;
  let taskRuns = 0;
  const gate = new Promise((resolve) => {
    releaseTask = resolve;
  });
  const runner = createCheckRunner(async () => {
    taskRuns += 1;
    await gate;
    return "completed";
  }, 1);

  const first = runner.run("same-monitor");
  const duplicate = runner.run("same-monitor");
  assert.strictEqual(first, duplicate);
  await Promise.resolve();
  assert.equal(taskRuns, 1);
  assert.throws(() => runner.run("another-monitor"), (error) => error.statusCode === 503);

  releaseTask();
  assert.equal(await first, "completed");
  await runner.waitForIdle();
  assert.equal(runner.activeCount, 0);
});
