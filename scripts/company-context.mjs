#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import { createClient } from "@supabase/supabase-js";

const repoRoot = process.cwd();
const contextFile = join(repoRoot, ".vscode", "company-context.json");
const args = process.argv.slice(2);
const listOnly = args.includes("--list");

function parseEnvText(text) {
  const values = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const [keyRaw, ...valueParts] = line.split("=");
    const key = keyRaw.trim();
    let value = valueParts.join("=").trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

async function readEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  const text = await readFile(filePath, "utf8");
  return parseEnvText(text);
}

async function getSupabaseConfig() {
  const repoEnvPath = join(repoRoot, ".env.local");
  const homeEnvPath = join(homedir(), ".env.local");

  const repoEnv = await readEnvFile(repoEnvPath);
  const homeEnv = await readEnvFile(homeEnvPath);

  const supabaseUrl =
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    repoEnv.SUPABASE_URL ??
    repoEnv.NEXT_PUBLIC_SUPABASE_URL ??
    homeEnv.SUPABASE_URL ??
    homeEnv.NEXT_PUBLIC_SUPABASE_URL;

  const supabaseServiceKey =
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    repoEnv.SUPABASE_SECRET_KEY ??
    repoEnv.SUPABASE_SERVICE_ROLE_KEY ??
    homeEnv.SUPABASE_SECRET_KEY ??
    homeEnv.SUPABASE_SERVICE_ROLE_KEY;

  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    repoEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    repoEnv.SUPABASE_PUBLISHABLE_KEY ??
    homeEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    homeEnv.SUPABASE_PUBLISHABLE_KEY;

  const supabaseApiKey = supabaseServiceKey ?? supabasePublishableKey;

  return {
    supabaseUrl,
    supabaseApiKey,
    usingServiceKey: Boolean(supabaseServiceKey),
  };
}

function formatStatus(company) {
  return [
    company.lifecycle ?? "-",
    company.status ?? "-",
    company.service_status ?? "-",
    company.commercial_status ?? "-",
  ].join("/");
}

async function fetchCompanies(supabaseUrl, supabaseApiKey) {
  const supabase = createClient(supabaseUrl, supabaseApiKey, {
    auth: { persistSession: false },
  });

  const { data, error } = await supabase
    .from("companies")
    .select(
      "id, name, is_internal, lifecycle, status, service_status, commercial_status, created_at"
    )
    .order("is_internal", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`No se pudo consultar companies: ${error.message}`);
  }

  return data ?? [];
}

async function saveContext(selectedCompany) {
  await mkdir(join(repoRoot, ".vscode"), { recursive: true });
  const payload = {
    selectedCompanyId: selectedCompany.id,
    selectedCompanyName: selectedCompany.name,
    selectedAt: new Date().toISOString(),
    selectedCompany: {
      id: selectedCompany.id,
      name: selectedCompany.name,
      isInternal: selectedCompany.is_internal,
      lifecycle: selectedCompany.lifecycle,
      status: selectedCompany.status,
      serviceStatus: selectedCompany.service_status,
      commercialStatus: selectedCompany.commercial_status,
      createdAt: selectedCompany.created_at,
    },
  };
  await writeFile(contextFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

async function pickCompanyInteractively(companies) {
  console.log("\nEmpresas registradas:\n");
  companies.forEach((company, index) => {
    const typeLabel = company.is_internal ? "Interna" : "Cliente";
    console.log(
      `${String(index + 1).padStart(2, " ")}. ${company.name} [${typeLabel}] (${formatStatus(company)})`
    );
  });

  const rl = createInterface({ input, output });
  const answer = await rl.question("\nElige el numero de empresa: ");
  rl.close();

  const index = Number.parseInt(answer, 10);
  if (!Number.isInteger(index) || index < 1 || index > companies.length) {
    throw new Error("Seleccion invalida. Usa un numero de la lista.");
  }

  return companies[index - 1];
}

async function main() {
  const { supabaseUrl, supabaseApiKey, usingServiceKey } = await getSupabaseConfig();
  if (!supabaseUrl || !supabaseApiKey) {
    throw new Error(
      "Faltan credenciales de Supabase. Configura SUPABASE_URL y una clave API (SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)."
    );
  }

  if (!usingServiceKey) {
    console.log(
      "Aviso: usando clave publishable. Si RLS bloquea el listado, usa SUPABASE_SECRET_KEY o SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  const companies = await fetchCompanies(supabaseUrl, supabaseApiKey);
  if (!companies.length) {
    console.log("No hay empresas registradas.");
    return;
  }

  if (listOnly) {
    console.log("Empresas registradas:\n");
    companies.forEach((company) => {
      const typeLabel = company.is_internal ? "Interna" : "Cliente";
      console.log(`- ${company.name} | ${typeLabel} | ${formatStatus(company)} | ${company.id}`);
    });
    return;
  }

  const selected = await pickCompanyInteractively(companies);
  await saveContext(selected);

  console.log("\nEmpresa activa para trabajo local:");
  console.log(`- ${selected.name} (${selected.id})`);
  console.log(`- Contexto guardado en: ${contextFile}`);
}

main().catch((error) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
