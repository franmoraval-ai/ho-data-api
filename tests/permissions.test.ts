import assert from "node:assert/strict";
import test from "node:test";

import {
  applicationRoles,
  canEditLeads,
  canManageClientPortfolio,
  canManageHr,
  canManageUsers,
} from "../lib/permissions.ts";

test("only internal commercial managers can manage the client portfolio", () => {
  assert.equal(canManageClientPortfolio("owner", true), true);
  assert.equal(canManageClientPortfolio("admin", true), true);
  assert.equal(canManageClientPortfolio("manager", true), true);
  assert.equal(canManageClientPortfolio("agent", true), false);
  assert.equal(canManageClientPortfolio("owner", false), false);
});

test("only owners and admins can manage users", () => {
  assert.deepEqual(
    applicationRoles.filter(canManageUsers),
    ["owner", "admin"]
  );
});

test("viewer cannot mutate leads or HR and agent only mutates leads", () => {
  assert.equal(canEditLeads("viewer"), false);
  assert.equal(canManageHr("viewer"), false);
  assert.equal(canEditLeads("agent"), true);
  assert.equal(canManageHr("agent"), false);
  assert.equal(canManageHr("manager"), true);
});