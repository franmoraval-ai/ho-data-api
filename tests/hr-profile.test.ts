import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("HR profile updates validate the module and tenant boundary", async () => {
  const actions = await readFile(
    "app/(panel)/modules/[slug]/actions.ts",
    "utf8"
  );

  assert.match(actions, /export async function updateHrPersonProfile/);
  assert.match(actions, /const membership = await authorizeHr\(\)/);
  assert.match(
    actions,
    /\.eq\("id", personId\)[\s\S]*\.eq\("company_id", membership\.companyId\)/
  );
  assert.match(actions, /revalidatePath\(`\/modules\/hr\/people\/\$\{personId\}`\)/);
});

test("HR profile page scopes person lookup to the active company", async () => {
  const page = await readFile(
    "app/(panel)/modules/[slug]/people/[id]/page.tsx",
    "utf8"
  );

  assert.match(page, /hasCompanyDashboardModule\(membership\.companyId, "rrhh"\)/);
  assert.match(
    page,
    /\.eq\("id", id\)[\s\S]*\.eq\("company_id", membership\.companyId\)/
  );
});