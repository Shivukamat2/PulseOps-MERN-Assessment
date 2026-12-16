import assert from "node:assert/strict";
import test from "node:test";
import { adjustMonitorTotal } from "../src/utils/metrics.js";

test("monitor total increments and expands pagination", () => {
  const pagination = { page: 1, limit: 100, total: 100, totalPages: 1 };

  assert.deepEqual(adjustMonitorTotal(pagination, 1), {
    page: 1,
    limit: 100,
    total: 101,
    totalPages: 2,
  });
});

test("monitor total decrements and contracts pagination", () => {
  const pagination = { page: 1, limit: 100, total: 101, totalPages: 2 };

  assert.deepEqual(adjustMonitorTotal(pagination, -1), {
    page: 1,
    limit: 100,
    total: 100,
    totalPages: 1,
  });
});

test("monitor total cannot decrement below zero and leaves missing pagination unchanged", () => {
  const pagination = { page: 1, limit: 20, total: 0, totalPages: 0 };

  assert.deepEqual(adjustMonitorTotal(pagination, -1), pagination);
  assert.equal(adjustMonitorTotal(null, 1), null);
});
