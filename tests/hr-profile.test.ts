import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  cleanHrDocumentName,
  hasValidHrDocumentSignature,
} from "../lib/hr/documents.ts";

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

test("HR documents use a private constrained bucket and tenant paths", async () => {
  const sql = await readFile(
    "supabase/migrations/202609290004_hr_person_documents.sql",
    "utf8"
  );

  assert.match(sql, /create table public\.hr_documents/);
  assert.match(sql, /size_bytes > 0 and size_bytes <= 3145728/);
  assert.match(sql, /'application\/pdf', 'image\/jpeg', 'image\/png'/);
  assert.match(
    sql,
    /'hr-documents',[\s\S]*false,[\s\S]*3145728/
  );
  assert.match(sql, /alter table public\.hr_documents enable row level security/);
  assert.match(sql, /storage\.foldername\(name\)\)\[1\]\)::uuid/);
  assert.match(sql, /storage\.foldername\(name\)\)\[2\]\)::uuid/);
  assert.match(sql, /owner_id = \(select auth\.uid\(\)::text\)/);
  assert.doesNotMatch(sql, /grant update on public\.hr_documents/);
});

test("HR document validation checks file signatures and cleans names", async () => {
  const pdf = new File([new TextEncoder().encode("%PDF-1.7")], "contrato.pdf", {
    type: "application/pdf",
  });
  const fakePdf = new File(["not a pdf"], "fake.pdf", {
    type: "application/pdf",
  });
  const png = new File([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ], "foto.png", { type: "image/png" });

  assert.equal(await hasValidHrDocumentSignature(pdf), true);
  assert.equal(await hasValidHrDocumentSignature(fakePdf), false);
  assert.equal(await hasValidHrDocumentSignature(png), true);
  assert.equal(cleanHrDocumentName("../contratoá?.pdf"), "contrato__.pdf");
});

test("HR document actions verify ownership and compensate failed metadata", async () => {
  const actions = await readFile(
    "app/(panel)/modules/[slug]/actions.ts",
    "utf8"
  );

  assert.match(actions, /export async function uploadHrDocument/);
  assert.match(actions, /export async function deleteHrDocument/);
  assert.match(actions, /`\$\{membership\.companyId\}\/\$\{personId\}\//);
  assert.match(actions, /\.eq\("company_id", membership\.companyId\)/);
  assert.match(
    actions,
    /if \(metadataError\) \{[\s\S]*\.remove\(\[storagePath\]\)/
  );
});