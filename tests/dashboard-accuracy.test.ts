import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("internal dashboard metrics only represent active operational records", async () => {
  const dashboard = await readFile("app/(panel)/dashboard/page.tsx", "utf8");

  assert.equal(
    dashboard.match(/\.is\("archived_at", null\)/g)?.length,
    2,
    "both the prospect total and pipeline must exclude archived leads"
  );
  assert.match(dashboard, /\.eq\("is_internal", false\)[\s\S]*\.eq\("lifecycle", "customer"\)/);
  assert.doesNotMatch(dashboard, /\.in\("lifecycle", \["customer", "paused"\]\)/);
  assert.match(dashboard, /label: "Clientes activos"/);
});