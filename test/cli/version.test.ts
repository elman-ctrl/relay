import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { formatVersion } from "../../src/cli/version.js";

const commit = "abcdef0123456789abcdef0123456789abcdef01";
const builtAt = "2026-04-23T19:00:00.000Z";

describe("version build provenance", () => {
  let root: string;
  let metadata: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "relay-version-"));
    metadata = join(root, "dist", "build-info.json");
    await mkdir(join(root, "dist"));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("includes the build commit and timestamp when present", async () => {
    await writeFile(metadata, JSON.stringify({ commit, builtAt }));
    expect(await formatVersion("0.5.2", pathToFileURL(metadata))).toBe(
      "rly v0.5.2 (commit abcdef0, built 2026-04-23T19:00:00.000Z)"
    );
  });

  it("preserves version-only output if the build metadata is missing", async () => {
    expect(await formatVersion("0.5.2", pathToFileURL(metadata))).toBe("rly v0.5.2");
  });

  it.each([
    "{",
    "null",
    "{}",
    JSON.stringify({ commit: "not-a-sha", builtAt }),
    JSON.stringify({ commit, builtAt: "invalid" }),
    JSON.stringify({ commit, builtAt: "2026-04-23" }),
  ])("falls back for invalid metadata: %s", async (content) => {
    await writeFile(metadata, content);
    expect(await formatVersion("0.5.2", pathToFileURL(metadata))).toBe("rly v0.5.2");
  });

  async function installBuildScript(project: string) {
    await mkdir(join(project, "scripts"), { recursive: true });
    const script = join(project, "scripts", "write-build-info.mjs");
    await copyFile(new URL("../../scripts/write-build-info.mjs", import.meta.url), script);
    return script;
  }

  it("writes the actual Git HEAD and ISO build date at build time", async () => {
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    git("init", "-q");
    git(
      "-c",
      "user.name=Relay Test",
      "-c",
      "user.email=relay-test@example.invalid",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "-m",
      "fixture"
    );
    const head = git("rev-parse", "HEAD");
    const script = await installBuildScript(root);
    execFileSync(process.execPath, [script]);
    const result = JSON.parse(await readFile(metadata, "utf8"));
    expect(result.commit).toBe(head);
    expect(new Date(result.builtAt).toISOString()).toBe(result.builtAt);
  });

  it("clears stale build info without using a parent repository's HEAD", async () => {
    execFileSync("git", ["-C", root, "init", "-q"]);
    execFileSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "user.name=Relay Test",
        "-c",
        "user.email=relay-test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "--allow-empty",
        "-m",
        "parent fixture",
      ],
      { stdio: "ignore" }
    );
    const nested = join(root, "package");
    const script = await installBuildScript(nested);
    const nestedInfo = join(nested, "dist", "build-info.json");
    await mkdir(join(nested, "dist"));
    await writeFile(nestedInfo, JSON.stringify({ commit, builtAt }));
    execFileSync(process.execPath, [script]);
    expect(JSON.parse(await readFile(nestedInfo, "utf8"))).toEqual({});
    expect(await formatVersion("0.5.2", pathToFileURL(nestedInfo))).toBe("rly v0.5.2");
  });
});
