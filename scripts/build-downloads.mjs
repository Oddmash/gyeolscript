import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = root;
const output = join(root, "docs/downloads");
const work = mkdtempSync(join(tmpdir(), "gyeol-dist-"));
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: "utf8", ...options });

function commandBin(version, hasContractCli, extension = "ts") {
  return `#!/usr/bin/env node
if (process.argv[2] === "--version" && process.argv.length === 3) {
  console.log(${JSON.stringify(version)});
} else if (process.argv[2] === "run") {
  await import("../src/cli.${extension}");
} else if (${hasContractCli}) {
  await import("../src/contract-cli.${extension}");
} else {
  console.log("Usage: gyeolscript run <file>");
}
`;
}

function filterFile(path) {
  return !/(?:^|\/)(?:\.[^/]*|[^/]+\.test\.[^/]+|README\.md)$/.test(path);
}

function publicSource(tag, unpack, staging) {
  const selected = ["src", "examples", "package.json"];
  const archive = execFileSync("git", ["-C", resolve(source), "archive", tag, ...selected]);
  run("tar", ["-xf", "-", "-C", unpack], { input: archive });
  cpSync(join(unpack, "src"), join(staging, "src"), { recursive: true, filter: filterFile });
  mkdirSync(join(staging, "examples"));
  for (const entry of readdirSync(join(unpack, "examples"), { withFileTypes: true })) {
    if (!/^(?:arithmetic\.(?:gyeol|ops)|article-service|contract-http)$/.test(entry.name)) continue;
    cpSync(join(unpack, "examples", entry.name), join(staging, "examples", entry.name), {
      recursive: true,
      filter: filterFile,
    });
  }
}

function compilePackage(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      compilePackage(path);
    } else if (entry.name.endsWith(".ts")) {
      const result = ts.transpileModule(readFileSync(path, "utf8"), {
        fileName: path,
        reportDiagnostics: true,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          rewriteRelativeImportExtensions: true,
        },
      });
      const error = result.diagnostics?.find(({ category }) => category === ts.DiagnosticCategory.Error);
      if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
      writeFileSync(path.replace(/\.ts$/, ".js"), result.outputText);
      rmSync(path);
    }
  }
}

try {
  const tokens = JSON.parse(readFileSync(join(root, "scripts/download-theme.json"), "utf8"));
  const declarations = Object.entries(tokens).map(([key, value]) => `  --${key}: ${value};`).join("\n");
  writeFileSync(join(root, "docs/download-tokens.css"), `/* Generated from scripts/download-theme.json. */\n:root {\n${declarations}\n}\n`);
  const page = join(root, "docs/index.html");
  const pageAssets = [
    "download-tokens.css", "download.css", "forest.css", "download.js",
    "assets/forest-cedar.webp", "assets/bricolage-grotesque-5.3.2-latin.woff2",
  ];
  const assetHash = createHash("sha256");
  for (const name of pageAssets) {
    assetHash.update(readFileSync(join(root, "docs", name)));
  }
  const assetVersion = assetHash.digest("hex").slice(0, 12);
  // Give newly deployed HTML fresh asset URLs even if the browser has an older theme cached.
  const html = readFileSync(page, "utf8").replace(
    /(\.\/(?:download(?:-tokens)?\.css|forest\.css|download\.js|assets\/forest-cedar\.webp))(?:\?v=[a-f0-9]+)?(?=")/g,
    `$1?v=${assetVersion}`,
  );
  writeFileSync(page, html);
  const versions = JSON.parse(readFileSync(join(root, "scripts/download-versions.json"), "utf8"));
  mkdirSync(output, { recursive: true });
  // A published archive is immutable even when packaging tools or metadata change.
  const manifest = join(output, "manifest.json");
  const assets = existsSync(manifest) ? JSON.parse(readFileSync(manifest, "utf8")) : [];
  for (const { tag } of versions) {
    if (!/^v\d+\.\d+\.\d+(?:-[\da-z]+(?:\.[\da-z]+)*)?$/.test(tag)) throw new Error(`Invalid tag: ${tag}`);
    const published = assets.find((asset) => asset.tag === tag);
    if (published) {
      for (const [name, digest] of Object.entries(published.files)) {
        if (createHash("sha256").update(readFileSync(join(output, name))).digest("hex") !== digest) {
          throw new Error(`Published archive changed: ${name}`);
        }
      }
      continue;
    }
    const version = tag.slice(1);
    const unpack = join(work, version);
    const staging = join(work, `gyeolscript-${version}`);
    mkdirSync(unpack);
    mkdirSync(staging);
    publicSource(tag, unpack, staging);
    const original = JSON.parse(readFileSync(join(unpack, "package.json"), "utf8"));
    if (original.version !== version) throw new Error(`Version mismatch: ${tag}`);
    const commit = run("git", ["-C", resolve(source), "rev-parse", `${tag}^{commit}`]).trim();
    const hasContractCli = existsSync(join(staging, "src/contract-cli.ts"));
    mkdirSync(join(staging, "bin"));
    writeFileSync(join(staging, "bin/gyeolscript.mjs"), commandBin(version, hasContractCli), { mode: 0o755 });
    writeFileSync(join(staging, "package.json"), JSON.stringify({
      name: "@oddmash/gyeolscript", version, type: "module",
      description: "GyeolScript contract and scripting CLI",
      license: "UNLICENSED", engines: original.engines,
      bin: { gyeolscript: "bin/gyeolscript.mjs" },
      files: ["src", "bin", "examples", "README.md"],
      repository: { type: "git", url: "https://github.com/Oddmash/gyeolscript.git" },
    }, null, 2) + "\n");
    writeFileSync(join(staging, "README.md"), `# GyeolScript ${tag}\n\nRuntime source snapshot from ${commit}. Requires Node ${original.engines.node}.\n\nRun \`node bin/gyeolscript.mjs --version\` or install this release's package archive to use the \`gyeolscript\` command.\n\nDownloads and usage: https://oddmash.github.io/gyeolscript/\n`);
    const prefix = `gyeolscript-${tag}`;
    const zip = `${prefix}-source.zip`;
    const tar = `${prefix}-source.tar.gz`;
    const npm = `${prefix}-npm.tgz`;
    rmSync(join(output, zip), { force: true });
    run("zip", ["-q", "-r", join(output, zip), `gyeolscript-${version}`], { cwd: work });
    run("tar", ["-czf", join(output, tar), "-C", work, `gyeolscript-${version}`]);
    // Node does not strip types inside package-manager dependency directories.
    compilePackage(join(staging, "src"));
    compilePackage(join(staging, "examples"));
    writeFileSync(join(staging, "bin/gyeolscript.mjs"), commandBin(version, hasContractCli, "js"), { mode: 0o755 });
    const [packed] = JSON.parse(run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", work, "--cache", join(work, "npm-cache")], { cwd: staging }));
    renameSync(join(work, packed.filename), join(output, npm));
    assets.push({ tag, commit, files: Object.fromEntries([zip, tar, npm].map((name) => [
      name, createHash("sha256").update(readFileSync(join(output, name))).digest("hex"),
    ])) });
  }
  writeFileSync(manifest, JSON.stringify(versions.map(({ tag }) => assets.find((asset) => asset.tag === tag)), null, 2) + "\n");
} finally {
  rmSync(work, { force: true, recursive: true });
}
