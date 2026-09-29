import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

test("use server modules only expose async runtime functions", async () => {
  const entries = await readdir("app", { recursive: true });
  const sourceFiles = entries.filter(
    (entry) => typeof entry === "string" && /\.(ts|tsx)$/.test(entry)
  );
  const invalidExports: string[] = [];

  for (const entry of sourceFiles) {
    const filePath = path.join("app", entry);
    const source = await readFile(filePath, "utf8");
    if (!source.startsWith('"use server";')) continue;

    const invalid = source.match(
      /^export\s+(?:const|let|var|class|function)\s+/gm
    );
    if (invalid) invalidExports.push(filePath);
  }

  assert.deepEqual(invalidExports, []);
});