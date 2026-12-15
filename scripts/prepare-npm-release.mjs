import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [tag, destination] = process.argv.slice(2);
if (!tag || !destination) {
  throw new Error("Usage: node scripts/prepare-npm-release.mjs <tag> <output-directory>");
}

const downloads = fileURLToPath(new URL("../docs/downloads/", import.meta.url));
const manifest = JSON.parse(readFileSync(join(downloads, "manifest.json"), "utf8"));
const filename = `gyeolscript-${tag}-npm.tgz`;
const release = manifest.find((entry) => entry.tag === tag);
const checksum = release?.files[filename];
if (!checksum) throw new Error(`No package archive recorded for ${tag}`);

const archive = join(downloads, filename);
const actual = createHash("sha256").update(readFileSync(archive)).digest("hex");
if (actual !== checksum) throw new Error(`Archive checksum mismatch for ${tag}`);

const staging = mkdtempSync(join(tmpdir(), "gyeol-npm-pack-"));
try {
  execFileSync("tar", ["-xzf", archive, "-C", staging]);
  const packageDir = join(staging, "package");
  const packagePath = join(packageDir, "package.json");
  const metadata = JSON.parse(readFileSync(packagePath, "utf8"));
  if (metadata.name !== "@oddmash/gyeolscript" || metadata.version !== tag.slice(1)) {
    throw new Error(`Unexpected package identity for ${tag}`);
  }

  // Point registry users to the canonical repository while retaining the published download bytes.
  metadata.repository = { type: "git", url: "git+https://github.com/Oddmash/gyeolscript.git" };
  metadata.homepage = "https://oddmash.github.io/gyeolscript/";
  writeFileSync(packagePath, JSON.stringify(metadata, null, 2) + "\n");
  const readme = join(packageDir, "README.md");
  writeFileSync(readme, readFileSync(readme, "utf8").replaceAll("oddmash.github.io/gyeolscript-downloads/", "oddmash.github.io/gyeolscript/"));

  const output = execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", resolve(destination), "--cache", join(staging, "cache")], {
    cwd: packageDir,
    encoding: "utf8",
  });
  const [pack] = JSON.parse(output);
  console.log(resolve(destination, pack.filename));
} finally {
  rmSync(staging, { force: true, recursive: true });
}
