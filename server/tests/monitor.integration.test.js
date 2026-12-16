import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";

const apiBaseUrl = "http://127.0.0.1:5000/api/monitors";
const runId = randomUUID();
const monitorName = `PulseOps integration test ${runId}`;
const monitorDescription = `integration-test:${runId}`;
const createPayload = {
  name: monitorName,
  description: monitorDescription,
  url: "https://example.com",
  method: "GET",
  intervalSec: 30,
  expectedStatus: 599,
  isActive: false,
};

let monitorId;
let scheduledCheck;
let failedCheck;
let recoveryCheck;

async function waitForCheck(monitorId, predicate, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const response = await fetch(
      `${apiBaseUrl}/${monitorId}/checks?page=1&limit=100`,
    );
    if (!response.ok) {
      throw new Error(`Check history lookup failed with HTTP ${response.status}.`);
    }

    const body = await response.json();
    const check = body.data?.find(predicate);
    if (check) {
      return check;
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error("Timed out waiting for the expected check history record.");
}

async function findCreatedMonitorId() {
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const response = await fetch(`${apiBaseUrl}?page=${page}&limit=100`);
    if (!response.ok) {
      throw new Error(`Cleanup lookup failed with HTTP ${response.status}.`);
    }

    const body = await response.json();
    const monitor = body.data?.find(
      (item) =>
        item.name === monitorName &&
        item.description === monitorDescription,
    );

    if (monitor?._id) {
      return String(monitor._id);
    }

    totalPages = body.pagination?.totalPages ?? page;
    page += 1;
  }

  return undefined;
}

test("Monitor CRUD integration", async (suite) => {
  let cleanupStatus = "no test-created monitor found";

  suite.after(async () => {
    try {
      monitorId ||= await findCreatedMonitorId();

      if (monitorId) {
        const response = await fetch(`${apiBaseUrl}/${monitorId}`, {
          method: "DELETE",
        });

        if (response.status === 204) {
          cleanupStatus = "deleted test-created monitor";
        } else if (response.status === 404) {
          cleanupStatus = "test-created monitor was already deleted";
        } else {
          cleanupStatus = `failed with HTTP ${response.status}`;
          assert.fail(`Cleanup failed: ${cleanupStatus}.`);
        }
      }

      console.log(`Monitor integration cleanup: ${cleanupStatus}`);
    } catch (error) {
      cleanupStatus = `failed: ${error.message}`;
      console.error(`Monitor integration cleanup: ${cleanupStatus}`);
      throw error;
    }
  });

  await suite.test("GET /api/monitors returns 200 and a paginated list", async () => {
    const response = await fetch(apiBaseUrl);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(body.data));
    assert.equal(typeof body.pagination?.total, "number");
  });

  await suite.test("POST creates a uniquely named monitor", async () => {
    const response = await fetch(apiBaseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(createPayload),
    });
    const body = await response.json();

    monitorId = body.data?._id ? String(body.data._id) : undefined;

    assert.equal(response.status, 201);
    assert.ok(monitorId, "create response should include the generated MongoDB ID");
    assert.equal(body.data.name, monitorName);
    assert.equal(body.data.url, createPayload.url);
    assert.equal(body.data.method, "GET");
  });

  await suite.test("GET /api/monitors includes the created monitor", async (context) => {
    if (!monitorId) {
      context.skip("Monitor creation did not return an ID.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}?limit=100`);
    const body = await response.json();
    const createdMonitor = body.data?.find(
      (item) => String(item._id) === monitorId,
    );

    assert.equal(response.status, 200);
    assert.ok(createdMonitor, "created monitor should appear in the list");
    assert.equal(createdMonitor.name, monitorName);
  });

  await suite.test("GET /api/monitors/:id returns the monitor details", async (context) => {
    if (!monitorId) {
      context.skip("Monitor creation did not return an ID.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}/${monitorId}`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(String(body.data?._id), monitorId);
    assert.equal(body.data?.name, monitorName);
  });

  await suite.test("PATCH updates and persists the monitoring interval", async (context) => {
    if (!monitorId) {
      context.skip("Monitor creation did not return an ID.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ intervalSec: 90 }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.data?.intervalSec, 90);

    const persistedResponse = await fetch(`${apiBaseUrl}/${monitorId}`);
    const persistedBody = await persistedResponse.json();
    assert.equal(persistedResponse.status, 200);
    assert.equal(persistedBody.data?.intervalSec, 90);
  });

  await suite.test("disabled monitor can be enabled and checked by the scheduler", async (context) => {
    if (!monitorId) {
      context.skip("Monitor creation did not return an ID.");
      return;
    }

    const disabledResponse = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    });
    const disabledBody = await disabledResponse.json();
    assert.equal(disabledResponse.status, 200);
    assert.equal(disabledBody.data?.isActive, false);

    const enabledResponse = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: true }),
    });
    const enabledBody = await enabledResponse.json();
    assert.equal(enabledResponse.status, 200);
    assert.equal(enabledBody.data?.isActive, true);

    scheduledCheck = await waitForCheck(
      monitorId,
      (check) => check.status === "down",
    );
    assert.equal(scheduledCheck.status, "down");
    assert.equal(Number.isInteger(scheduledCheck.statusCode), true);
    assert.equal(Number.isFinite(scheduledCheck.responseTimeMs), true);
    assert.equal(scheduledCheck.responseTimeMs >= 0, true);

    const monitorResponse = await fetch(`${apiBaseUrl}/${monitorId}`);
    const monitorBody = await monitorResponse.json();
    assert.equal(monitorResponse.status, 200);
    assert.equal(monitorBody.data?.currentStatus, "down");
    assert.ok(monitorBody.data?.lastCheckedAt);
  });

  await suite.test("manual check persists status and opens an incident after repeated failures", async (context) => {
    if (!monitorId || !scheduledCheck) {
      context.skip("A scheduled check was not recorded.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}/${monitorId}/check`, {
      method: "POST",
    });
    const body = await response.json();
    failedCheck = body.data?.checkResult;

    assert.equal(response.status, 200);
    assert.equal(failedCheck?.status, "down");
    assert.equal(Number.isInteger(failedCheck?.statusCode), true);
    assert.equal(Number.isFinite(failedCheck?.responseTimeMs), true);
    assert.equal(failedCheck.responseTimeMs >= 0, true);
    assert.notEqual(failedCheck._id, scheduledCheck._id);

    const historyResponse = await fetch(
      `${apiBaseUrl}/${monitorId}/checks?page=1&limit=100`,
    );
    const historyBody = await historyResponse.json();
    assert.equal(historyResponse.status, 200);
    assert.ok(
      historyBody.data?.some((check) => check._id === failedCheck._id),
      "manual check should be persisted in history",
    );

    const incidentResponse = await fetch(
      `${apiBaseUrl}/${monitorId}/incidents?page=1&limit=100`,
    );
    const incidentBody = await incidentResponse.json();
    assert.equal(incidentResponse.status, 200);
    const activeIncident = incidentBody.data?.find(
      (incident) => incident.resolvedAt === null,
    );
    assert.ok(activeIncident, "two failed checks should open an incident");
    assert.match(activeIncident.cause, /Expected HTTP 599/);
    assert.ok(activeIncident.startedAt);
  });

  await suite.test("successful manual check updates status and resolves the incident", async (context) => {
    if (!monitorId || !failedCheck?.statusCode) {
      context.skip("A failed check with an HTTP status code was not recorded.");
      return;
    }

    const updateResponse = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedStatus: failedCheck.statusCode }),
    });
    const updateBody = await updateResponse.json();
    assert.equal(updateResponse.status, 200);
    assert.equal(updateBody.data?.expectedStatus, failedCheck.statusCode);

    const response = await fetch(`${apiBaseUrl}/${monitorId}/check`, {
      method: "POST",
    });
    const body = await response.json();
    recoveryCheck = body.data?.checkResult;

    assert.equal(response.status, 200);
    assert.equal(recoveryCheck?.status, "up");
    assert.equal(recoveryCheck?.statusCode, failedCheck.statusCode);
    assert.equal(Number.isFinite(recoveryCheck?.responseTimeMs), true);
    assert.equal(recoveryCheck.responseTimeMs >= 0, true);
    assert.equal(body.data?.monitor?.currentStatus, "up");

    const historyResponse = await fetch(
      `${apiBaseUrl}/${monitorId}/checks?page=1&limit=100`,
    );
    const historyBody = await historyResponse.json();
    assert.equal(historyResponse.status, 200);
    assert.ok(
      historyBody.data?.some((check) => check._id === recoveryCheck._id),
      "recovery check should be persisted in history",
    );

    const incidentResponse = await fetch(
      `${apiBaseUrl}/${monitorId}/incidents?page=1&limit=100`,
    );
    const incidentBody = await incidentResponse.json();
    assert.equal(incidentResponse.status, 200);
    const resolvedIncident = incidentBody.data?.find(
      (incident) => incident.resolvedAt !== null,
    );
    assert.ok(resolvedIncident, "successful check should resolve the incident");
    assert.ok(Date.parse(resolvedIncident.resolvedAt) >= Date.parse(resolvedIncident.startedAt));
  });

  await suite.test("disabled monitor state persists", async (context) => {
    if (!monitorId || !recoveryCheck) {
      context.skip("Recovery check was not recorded.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.data?.isActive, false);

    const persistedResponse = await fetch(`${apiBaseUrl}/${monitorId}`);
    const persistedBody = await persistedResponse.json();
    assert.equal(persistedResponse.status, 200);
    assert.equal(persistedBody.data?.isActive, false);
  });

  await suite.test("DELETE removes the monitor and its detail endpoint returns 404", async (context) => {
    if (!monitorId) {
      context.skip("Monitor creation did not return an ID.");
      return;
    }

    const response = await fetch(`${apiBaseUrl}/${monitorId}`, {
      method: "DELETE",
    });

    assert.equal(response.status, 204);

    const deletedResponse = await fetch(`${apiBaseUrl}/${monitorId}`);
    assert.equal(deletedResponse.status, 404);
  });

  await suite.test("POST rejects an invalid URL", async () => {
    const response = await fetch(apiBaseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...createPayload,
        name: `${monitorName} invalid URL`,
        url: "ftp://example.com",
      }),
    });

    assert.equal(response.status, 400);
  });

  await suite.test("POST rejects an unsafe HTTP method", async () => {
    const response = await fetch(apiBaseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...createPayload,
        name: `${monitorName} invalid method`,
        method: "DELETE",
      }),
    });

    assert.equal(response.status, 400);
  });

  await suite.test("GET rejects an invalid MongoDB ObjectId", async () => {
    const response = await fetch(`${apiBaseUrl}/not-an-object-id`);
    assert.equal(response.status, 400);
  });

  await suite.test("GET returns 404 for a valid but nonexistent ObjectId", async () => {
    const nonexistentId = randomBytes(12).toString("hex");
    const response = await fetch(`${apiBaseUrl}/${nonexistentId}`);
    assert.equal(response.status, 404);
  });
});
