# export-size-svg

Generate SVG bar charts of minified, gzipped sizes for selected JavaScript and TypeScript exports.

[![Docs](https://img.shields.io/badge/Docs-read-%23fdf9f5)](https://crimx.github.io/export-size-svg/)
[![Build Status](https://github.com/crimx/export-size-svg/actions/workflows/build.yml/badge.svg)](https://github.com/crimx/export-size-svg/actions/workflows/build.yml)
[![npm-version](https://img.shields.io/npm/v/export-size-svg.svg)](https://www.npmjs.com/package/export-size-svg)

## Example

[![@embra/reactivity](https://embrajs.github.io/reactivity/assets/export-size.svg)](https://github.com/embrajs/reactivity)

## Quick Start

Install as a dev dependency (or run directly with `npx`):

```bash
npm install --save-dev export-size-svg
```

Create `.export-size-svg.mjs` in your project root:

```javascript
import { defineConfig } from "export-size-svg";

export default defineConfig({
  title: "my-lib",
  out: "./docs/images",
  exports: [
    { title: "Total", code: `export * from "./src"` },
    { title: "Core", code: `export { hello } from "./src"` },
    { title: "Total without Core", code: `export * from "./src"`, externals: ["./core"] },
  ],
});
```

Run the CLI:

```bash
npx export-size-svg
```

Or add a script to `package.json`:

```json
{
  "scripts": {
    "export-size": "export-size-svg"
  }
}
```

The command prints gzipped and raw minified sizes to the terminal and writes the chart to `./docs/images/export-size.svg` (or `./export-size.svg` when `out` is omitted).

## Configuration

### Grouping Exports

Organize related exports into 1-level groups. Grouped entries render under a section heading with branch connectors in the SVG and indented sections in terminal output.

```javascript
import { defineConfig } from "export-size-svg";

export default defineConfig({
  exports: [
    { title: "Total", code: `export * from "./src"` },
    {
      title: "Core",
      exports: [
        { title: "hello", code: `export { hello } from "./src"` },
        { title: "world", code: `export { world } from "./src"` },
      ],
    },
    {
      title: "Utils",
      externals: ["./core"],
      externalSymbols: ["sharedHelper"],
      exports: [{ title: "helper", code: `export { helper } from "./src"` }],
    },
  ],
});
```

`externals` and `externalSymbols` defined on a group apply to every entry in that group and merge with any entry-level settings.

### Excluding Modules and Shared Symbols

When measuring an export's incremental cost, you can exclude dependencies at two levels:

- **`externals`**: Module specifiers passed to esbuild's `external` option (for example, peer dependencies like `"react"` or an internal module like `"./core"`). To exclude dependencies across all entries, set `esbuildOptions.external`.
- **`externalSymbols`**: Top-level variable, function, or class names (`string | RegExp`) rewritten as external imports before Rollup tree-shaking. Use this when shared helpers live in the same module or bundled file and cannot be excluded by path alone.

```javascript
export default defineConfig({
  exports: [
    {
      title: "parse",
      code: `export { parse } from "./src"`,
      externals: ["./runtime"],
      externalSymbols: ["sharedHelper", /^internal_/],
    },
  ],
});
```

### Customizing the SVG Card

Control the card title, width, bar scale, and colors through `title` and `svg`:

```javascript
export default defineConfig({
  title: "my-lib",
  exports: [
    { title: "*", code: `export * from "./src"` },
    { title: "hello", code: `export { hello } from "./src"` },
  ],
  svg: {
    baselineSize: 1000,
    cardWidth: 350,
    theme: {
      titleColor: "#bd93f9f5",
      groupTitleColor: "#bd93f9f5",
      textColor: "#f8f8f2",
      progressColor: "#bd93f9",
      progressTrackColor: "#bd93f934",
      backgroundColor: "#282a36",
    },
  },
});
```

- `baselineSize`: Byte count corresponding to a full-width progress bar. Defaults to the largest measured gzipped size across all entries.
- `cardWidth`: SVG width in pixels. Defaults to `300`.
- `theme`: All color fields are optional; `groupTitleColor` defaults to `titleColor`.

## CLI

```bash
export-size-svg [options]
```

| Flag                  | Description                                                                                                | Default                |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------- |
| `-c, --config <path>` | Path to the configuration file.                                                                            | `.export-size-svg.mjs` |
| `-o, --out <path>`    | Output directory (writes `<dir>/export-size.svg`) or explicit `.svg` file path. Overrides `out` in config. | `./export-size.svg`    |
| `--dry-run`           | Print gzipped and raw sizes to stdout without writing the SVG file.                                        | `false`                |
| `--debug`             | Write intermediate bundle artifacts to `export-size-debug/` beside the SVG output path.                    | `false`                |
| `-v, --version`       | Show the installed version.                                                                                |                        |
| `-h, --help`          | Show CLI usage help.                                                                                       |                        |

### Dry Run

Use `--dry-run` to check export sizes locally or in CI without modifying SVG files:

```bash
npx export-size-svg --dry-run
```

```text
Example: @wopjs/disposable
  *                  909 B gzip  (2697 B raw)
  Containers
    disposableStore  383 B gzip  ( 791 B raw)
    disposableMap    396 B gzip  ( 816 B raw)
    disposableOne    325 B gzip  ( 618 B raw)
  Helpers
    abortable        182 B gzip  ( 249 B raw)
    join             143 B gzip  ( 162 B raw)
```

### Debugging Bundle Output

When a measured export is larger than expected, pass `--debug` to inspect the exact code counted in each entry:

```bash
npx export-size-svg --debug
```

This creates an `export-size-debug/` folder next to the SVG output containing:

- `export-size.debug.json`: Full measurement results and code payloads.
- `<title>.bundled.js`: Code after esbuild bundling and Rollup tree-shaking.
- `<title>.minified.js`: Final minified code (with top-level `import`/`export` statements removed) that gets measured.

Grouped entries are placed inside subdirectories named after each group.

## How Sizes Are Measured

Each entry's `code` is bundled as ESM with esbuild (`process.env.NODE_ENV` set to `"production"` and `__NODE__` set to `false`), with any configured `externalSymbols` converted to external imports. Rollup then tree-shakes the result, esbuild minifies it, and top-level `import`/`export` syntax is stripped before measuring UTF-8 byte length (raw) and gzipped size (`gzip-size`). The SVG chart plots gzipped sizes; the CLI prints both.

## Options

| Option           | Type                                    | Default               | Description                                                                                                                      |
| ---------------- | --------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `exports`        | `(ExportOption \| ExportGroupOption)[]` | Required              | Export entries or 1-level groups to measure.                                                                                     |
| `title`          | `string`                                |                       | Optional heading rendered at the top of the SVG card.                                                                            |
| `out`            | `string`                                | `"./export-size.svg"` | Output directory or `.svg` file path.                                                                                            |
| `resolveDir`     | `string`                                | `process.cwd()`       | Base directory for resolving imports in entry `code`.                                                                            |
| `tsx`            | `boolean`                               | `false`               | Parse entry `code` with esbuild's `tsx` loader instead of `ts`.                                                                  |
| `esbuildOptions` | `BuildOptions`                          |                       | Additional [esbuild options](https://esbuild.github.io/api/) (such as `platform`, `target`, `external`, `define`, or `plugins`). |
| `svg`            | `SVGOptions`                            |                       | Chart sizing (`baselineSize`, `cardWidth`) and `theme` colors.                                                                   |

See the [API documentation](https://crimx.github.io/export-size-svg/) for full TypeScript definitions (`Options`, `ExportOption`, `ExportGroupOption`, and `SVGOptions`).
