#!/usr/bin/env node

import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { cwd } from "node:process";
import { fileURLToPath } from "node:url";
import sade from "sade";

import { exportSizes } from "./bundle.mjs";
import { generateSVG } from "./svg.mjs";

async function main() {
  const __dirname = fileURLToPath(new URL(".", import.meta.url));
  const pkg = await readFile(join(__dirname, "../package.json"), "utf-8").then(JSON.parse);
  sade(pkg.name, true)
    .version(pkg.version)
    .option("--config, -c", "Custom config file path.")
    .option("--out, -o", "Output file path for the SVG.")
    .option("--dry-run", "Print export sizes without writing the SVG.")
    .option("--debug", "Generate debug artifacts alongside the SVG.")
    .action(start)
    .parse(process.argv);
}

async function start(args) {
  const cwdPath = cwd();

  const configPath = args.config || ".export-size-svg.mjs";
  const configAbsolutePath = isAbsolute(configPath) ? configPath : join(cwdPath, configPath);

  const options = await import(configAbsolutePath).then((module) => module.default);

  const outOption = args.out || options.out;
  const outPath = outOption
    ? outOption.endsWith(".svg")
      ? outOption
      : join(outOption, "export-size.svg")
    : "./export-size.svg";
  const outAbsolutePath = isAbsolute(outPath) ? outPath : join(cwdPath, outPath);
  const outDirPath = dirname(outAbsolutePath);

  const sizes = await exportSizes(options);
  printSizes(options.title, sizes);

  if (!args["dry-run"]) {
    const svg = generateSVG(options.title, options.svg, sizes);
    if (!existsSync(outDirPath)) {
      await mkdir(outDirPath, { recursive: true });
    }
    await writeFile(outAbsolutePath, svg);
    console.log(`SVG file generated at: ${outAbsolutePath}`);
  }

  if (args.debug) {
    const debugDir = join(outDirPath, "export-size-debug");
    if (existsSync(debugDir)) {
      await rm(debugDir, { recursive: true, force: true });
    }
    await mkdir(debugDir, { recursive: true });

    await writeFile(join(debugDir, "export-size.debug.json"), JSON.stringify(sizes, null, 2));
    for (const entry of sizes) {
      if ("exports" in entry) {
        const groupDebugDir = join(debugDir, sanitize(entry.title));
        await mkdir(groupDebugDir, { recursive: true });
        for (const item of entry.exports) {
          await writeFile(join(groupDebugDir, `${sanitize(item.title)}.bundled.js`), item.bundled);
          await writeFile(join(groupDebugDir, `${sanitize(item.title)}.minified.js`), item.minified);
        }
      } else {
        await writeFile(join(debugDir, `${sanitize(entry.title)}.bundled.js`), entry.bundled);
        await writeFile(join(debugDir, `${sanitize(entry.title)}.minified.js`), entry.minified);
      }
    }
    console.log(`Debug files generated at: ${debugDir}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

/**
 * @param {string | undefined} title
 * @param {Awaited<ReturnType<typeof exportSizes>>} sizes
 */
function printSizes(title, sizes) {
  const baseIndent = title ? "  " : "";
  const rows = [];

  if (title) {
    rows.push({ kind: "header", text: title });
  }

  for (const entry of sizes) {
    if ("exports" in entry) {
      rows.push({ kind: "header", text: `${baseIndent}${entry.title}` });
      for (const item of entry.exports) {
        rows.push({
          kind: "item",
          label: `${baseIndent}  ${item.title}`,
          gzip: `${item.size} B`,
          raw: `${item.rawSize} B`,
        });
      }
    } else {
      rows.push({
        kind: "item",
        label: `${baseIndent}${entry.title}`,
        gzip: `${entry.size} B`,
        raw: `${entry.rawSize} B`,
      });
    }
  }

  let maxLabel = 0;
  let maxGzip = 0;
  let maxRaw = 0;
  for (const row of rows) {
    if (row.kind === "item") {
      if (row.label.length > maxLabel) maxLabel = row.label.length;
      if (row.gzip.length > maxGzip) maxGzip = row.gzip.length;
      if (row.raw.length > maxRaw) maxRaw = row.raw.length;
    }
  }

  for (const row of rows) {
    if (row.kind === "header") {
      console.log(row.text);
    } else {
      console.log(
        `${row.label.padEnd(maxLabel)}  ${row.gzip.padStart(maxGzip)} gzip  (${row.raw.padStart(maxRaw)} raw)`,
      );
    }
  }
}

/**
 * @param {string} title
 * @returns {string}
 */
function sanitize(title) {
  // Normalize unicode
  if (typeof title.normalize === "function") {
    title = title.normalize("NFC");
  }

  // Replace path separators with underscore
  title = title.replace(/[/\\]+/g, "_");

  // Remove control chars and characters illegal on Windows/most filesystems
  // eslint-disable-next-line no-control-regex
  title = title.replace(/[\x00-\x1F\x7F<>:"|?*]/g, "");

  // Collapse multiple whitespace to a single underscore and trim
  title = title.replace(/\s+/g, "_").trim();

  // Remove leading/trailing dots and spaces (Windows dislikes trailing dots/spaces)
  title = title.replace(/^[. ]+|[. ]+$/g, "");

  // Avoid reserved Windows filenames like CON, PRN, AUX, NUL, COM1..COM9, LPT1..LPT9
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..*)?$/i.test(title)) {
    title = "_" + title;
  }

  // Keep reasonably short (reserve room for extensions)
  const MAX_LEN = 200;
  if (title.length > MAX_LEN) title = title.slice(0, MAX_LEN).trim();

  return title;
}
