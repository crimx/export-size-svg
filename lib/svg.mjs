import prettyBytes from "pretty-bytes";

/**
 * @typedef {{ title: string, size: number }} SizeItem
 * @typedef {{ title: string, exports: SizeItem[] }} SizeGroup
 */

/**
 * @param {string} str
 * @returns {string}
 */
function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * @param {string} str
 * @param {string} prefix
 * @returns {string}
 */
function indent(str, prefix) {
  return str
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

/**
 * @param {(SizeItem | SizeGroup)[]} sizes
 * @returns {number}
 */
function getMaxSize(sizes) {
  let max = 0;
  for (const entry of sizes) {
    if ("exports" in entry) {
      for (const item of entry.exports) {
        if (item.size > max) max = item.size;
      }
    } else if (entry.size > max) {
      max = entry.size;
    }
  }
  return max;
}

/**
 * @param {(SizeItem | SizeGroup)[]} sizes
 * @returns {string}
 */
function buildDescription(sizes) {
  const parts = [];
  for (const entry of sizes) {
    if ("exports" in entry) {
      if (entry.exports.length > 0) {
        const items = entry.exports.map((item) => `${item.title}: ${prettyBytes(item.size)}`).join(", ");
        parts.push(`${entry.title} (${items})`);
      } else {
        parts.push(entry.title);
      }
    } else {
      parts.push(`${entry.title}: ${prettyBytes(entry.size)}`);
    }
  }
  return parts.length > 0 ? `Minified, gzipped export sizes: ${parts.join("; ")}` : "Minified, gzipped export sizes";
}

/**
 * @param {string | undefined} title
 * @param {import("./main").SVGOptions | undefined} options
 * @param {(SizeItem | SizeGroup)[]} sizes
 * @returns {string}
 * @see {@link https://github.com/anuraghazra/github-readme-stats}
 */
export function generateSVG(title, options, sizes) {
  const { cardWidth = 300, baselineSize = getMaxSize(sizes) } = options || {};
  const {
    titleColor = "#bd93f9f5",
    groupTitleColor = titleColor,
    backgroundColor = "#282a36",
    textColor = "#f8f8f2",
    progressColor = "#bd93f9",
    progressTrackColor = "#bd93f934",
  } = options?.theme || {};
  const verticalPadding = 30;
  const titleHeight = title ? 20 : 0;
  const hasGroups = sizes.some((entry) => "exports" in entry);
  const leftIndent = hasGroups ? 12 : 0;
  const contentX = 25 + leftIndent;
  const progressWidth = cardWidth - 100 - leftIndent;

  const itemHeight = 40;
  const groupHeaderHeight = 24;
  const groupGap = 14;

  let cursorY = 0;
  let prevWasGroup = false;
  const fragments = [];

  for (const entry of sizes) {
    if ("exports" in entry) {
      if (cursorY > 0) cursorY += groupGap;
      const groupStartY = cursorY;
      const groupChildren = [
        `<rect x="-12" y="5.5" width="3" height="12" rx="1.5" fill="${progressColor}" />`,
        `<text x="0" y="16" class="group-header">${escapeXml(entry.title)}</text>`,
      ];

      let groupCursorY = groupHeaderHeight;
      for (const item of entry.exports) {
        groupChildren.push(
          sizeItem(progressColor, progressTrackColor, progressWidth, baselineSize, groupCursorY, item.title, item.size),
        );
        groupCursorY += itemHeight;
      }

      if (entry.exports.length > 0) {
        const trunkX = -10.5;
        const radius = 5;
        const branchEndX = -3.5;
        const trunkStartY = groupHeaderHeight;
        const lastBranchY = groupHeaderHeight + (entry.exports.length - 1) * itemHeight + 29;
        const pathParts = [
          `M ${trunkX} ${trunkStartY} V ${lastBranchY - radius} Q ${trunkX} ${lastBranchY} ${trunkX + radius} ${lastBranchY} H ${branchEndX}`,
        ];
        for (let k = 0; k < entry.exports.length - 1; k++) {
          const branchY = groupHeaderHeight + k * itemHeight + 29;
          pathParts.push(
            `M ${trunkX} ${branchY - radius} Q ${trunkX} ${branchY} ${trunkX + radius} ${branchY} H ${branchEndX}`,
          );
        }
        groupChildren.push(
          `<path d="${pathParts.join(" ")}" fill="none" stroke="${progressTrackColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`,
        );
      }

      fragments.push(`<g transform="translate(0, ${groupStartY})">\n${indent(groupChildren.join("\n"), "  ")}\n</g>`);

      cursorY += groupCursorY;
      prevWasGroup = true;
    } else {
      if (prevWasGroup) cursorY += groupGap;
      fragments.push(
        sizeItem(progressColor, progressTrackColor, progressWidth, baselineSize, cursorY, entry.title, entry.size),
      );
      cursorY += itemHeight;
      prevWasGroup = false;
    }
  }

  const cardHeight = cursorY + verticalPadding * 2 + titleHeight;
  const svgTitle = title || "Export Sizes";
  const svgDesc = buildDescription(sizes);
  const titleElement = title
    ? `  <text x="25" y="${verticalPadding}" class="header">${escapeXml(title)}</text>\n\n`
    : "";

  return `<svg width="${cardWidth}" height="${cardHeight}" viewBox="0 0 ${cardWidth} ${cardHeight}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId descId">
  <title id="titleId">${escapeXml(svgTitle)}</title>
  <desc id="descId">${escapeXml(svgDesc)}</desc>
  <style>
    .header {
      font: 600 18px 'Segoe UI', Ubuntu, Sans-Serif;
      fill: ${titleColor};
    }
    @supports(-moz-appearance: auto) {
      /* Selector detects Firefox */
      .header { font-size: 15.5px; }
    }
    .group-header {
      font: 600 13px 'Segoe UI', Ubuntu, Sans-Serif;
      fill: ${groupTitleColor};
    }
    .text {
      font: 400 11px 'Segoe UI', Ubuntu, Sans-Serif;
      fill: ${textColor};
    }
  </style>

  <rect x="0.5" y="0.5" rx="4.5" height="${cardHeight - 2}" stroke="#e4e2e2" width="${cardWidth - 2}" fill="${backgroundColor}" stroke-opacity="1" />

${titleElement}  <g transform="translate(${contentX}, ${verticalPadding + titleHeight})">
${indent(fragments.join("\n"), "    ")}
  </g>
</svg>
`;
}

/**
 * @param {string} progressColor
 * @param {string} progressTrackColor
 * @param {number} progressWidth
 * @param {number} baselineSize
 * @param {number} y
 * @param {string} title
 * @param {number} size
 * @returns {string}
 */
function sizeItem(progressColor, progressTrackColor, progressWidth, baselineSize, y, title, size) {
  const ratio = Math.min(Math.max(size / (baselineSize || 1000), 0), 1);
  const barWidth = +(progressWidth * ratio).toFixed(2);
  const progressBar =
    barWidth > 0
      ? `\n  <rect x="0" y="25" width="${barWidth}" height="8" rx="5" ry="5" fill="${progressColor}" />`
      : "";
  return `<g transform="translate(0, ${y})">
  <text x="2" y="15" class="text">${escapeXml(title)}</text>
  <text x="${progressWidth + 15}" y="34" class="text">${prettyBytes(size)}</text>
  <rect x="0" y="25" width="${progressWidth}" height="8" rx="5" ry="5" fill="${progressTrackColor}" />${progressBar}
</g>`;
}
