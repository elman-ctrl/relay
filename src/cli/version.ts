import { readFile } from "node:fs/promises";

// Both the source and compiled CLI read the same build artifact. Never invoke
// Git at runtime: installed packages and users' working directories may not be
// Git repositories (or may refer to an entirely different repository).
export async function formatVersion(
  version: string,
  metadataPath = new URL("../../dist/build-info.json", import.meta.url)
): Promise<string> {
  const base = `rly v${version}`;
  try {
    const metadata: unknown = JSON.parse(await readFile(metadataPath, "utf8"));
    if (typeof metadata !== "object" || metadata === null) return base;
    const { commit, builtAt } = metadata as Record<string, unknown>;
    if (typeof commit !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) return base;
    if (typeof builtAt !== "string" || !Number.isFinite(Date.parse(builtAt))) return base;
    if (new Date(builtAt).toISOString() !== builtAt) return base;
    return `${base} (commit ${commit.slice(0, 7)}, built ${builtAt})`;
  } catch {
    return base;
  }
}
