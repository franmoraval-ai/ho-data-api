import assert from "node:assert/strict";
import test from "node:test";

import { getConfiguredWidgetKeys, moduleAnalyticsWidgets } from "../lib/module-analytics.ts";

test("module analytics defaults to every supported widget", () => {
  assert.deepEqual(
    getConfiguredWidgetKeys("rrhh", {}),
    moduleAnalyticsWidgets.rrhh.map((widget) => widget.key)
  );
});

test("module analytics preserves configured order and rejects unknown widgets", () => {
  assert.deepEqual(
    getConfiguredWidgetKeys("rrhh", {
      analyticsWidgets: ["pending_requests", "malicious_query", "active_employees", 42],
    }),
    ["pending_requests", "active_employees"]
  );
});

test("an explicit empty configuration renders no widgets", () => {
  assert.deepEqual(getConfiguredWidgetKeys("analitica", { analyticsWidgets: [] }), []);
});