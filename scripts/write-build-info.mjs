#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), ".."));
const dist = join(root, "dist");
let metadata = {};

try {
  const git = (args) => execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 5000,
  }).trim();
  // A tarball installed under a different Git worktree must not accidentally
  // record that parent project's revision as Relay's build commit.
  if (realpathSync(git(["rev-parse", "--show-toplevel"])) === root) {
    const commit = git(["rev-parse", "--verify", "HEAD"]);
    if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) {
      metadata = { commit, builtAt: new Date().toISOString() };
    }
  }
} catch {
  // Git may be unavailable (for example, during npm package installation).
  // A version-only result is preferable to failing the build or guessing.
}

mkdirSync(dist, { recursive: true });
// Always replace old metadata, including after a build without Git metadata.
writeFileSync(join(dist, "build-info.json"), JSON.stringify(metadata) + "\n");
