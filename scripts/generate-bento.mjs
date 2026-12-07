import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const cardsDir = path.join(rootDir, "assets", "cards");

const USERNAME = process.env.GITHUB_USER || "Udkam";
const TOKEN = process.env.GITHUB_TOKEN || "";
const CARD_COUNT = 4;

const LANG_COLORS = {
  Python: "#3572A5",
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  "C++": "#f34b7d",
  C: "#555555",
  Rust: "#dea584",
  Go: "#00ADD8",
  Lean: "#6d4aff",
  Shell: "#89e051",
  HTML: "#e34c26",
  CSS: "#563d7c",
};

// Transparent Primer-native palettes that blend seamlessly into
// GitHub Dark Default, Dark Dimmed, High Contrast, and Light themes.
const THEMES = {
  dark: {
    fill: "#ffffff",
    fillOpacity: "0.024",
    border: "#8b949e",
    borderOpacity: "0.28",
    title: "#58a6ff",
    desc: "#9198a1",
    meta: "#7d8590",
    pillFill: "#58a6ff",
    pillFillOpacity: "0.10",
    pillBorder: "#58a6ff",
    pillBorderOpacity: "0.32",
    pillText: "#79c0ff",
    icon: "#8b949e",
  },
  light: {
    fill: "#ffffff",
    fillOpacity: "0.55",
    border: "#d0d7de",
    borderOpacity: "0.95",
    title: "#0969da",
    desc: "#59636e",
    meta: "#656d76",
    pillFill: "#0969da",
    pillFillOpacity: "0.08",
    pillBorder: "#0969da",
    pillBorderOpacity: "0.28",
    pillText: "#0969da",
    icon: "#656d76",
  },
};

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": `${USERNAME}-bento-generator`,
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function ghJson(endpoint) {
  const res = await fetch(`https://api.github.com${endpoint}`, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${endpoint} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

function escapeXml(text = "") {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function charVisualWidth(ch) {
  const code = ch.codePointAt(0) || 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return 2.02;
  }
  return 1;
}

function wrapLines(text = "", maxUnits = 54, maxLines = 2) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return ["No description provided."];

  const lines = [];
  let current = "";
  let units = 0;

  for (const ch of clean) {
    const w = charVisualWidth(ch);
    if (units + w > maxUnits) {
      const lastSpace = current.lastIndexOf(" ");
      if (lastSpace > current.length * 0.55 && w === 1) {
        lines.push(current.slice(0, lastSpace).trimEnd());
        current = current.slice(lastSpace + 1) + ch;
        units = [...current].reduce((s, c) => s + charVisualWidth(c), 0);
      } else {
        lines.push(current.trimEnd());
        current = ch === " " ? "" : ch;
        units = current ? w : 0;
      }
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 1)).trimEnd()}…`;
        return lines;
      }
    } else {
      current += ch;
      units += w;
    }
  }

  if (current.trim() && lines.length < maxLines) {
    lines.push(current.trim());
  }
  return lines;
}

function renderCardSvg(project, themeName) {
  const t = THEMES[themeName];
  const accent = LANG_COLORS[project.language] || (themeName === "dark" ? "#58a6ff" : "#0969da");
  const lines = wrapLines(project.description, 54, 2);
  const titleText = project.name.length > 33 ? `${project.name.slice(0, 32)}…` : project.name;
  const updated = (project.pushedAt || "").slice(0, 10);

  const releaseTag = project.latestRelease || "";
  const pillWidth = releaseTag ? Math.max(52, Math.round(releaseTag.length * 6.8 + 18)) : 0;
  const pillX = 400 - pillWidth;

  const langLabel = project.language || "Research";
  const starChunk = project.stars > 0 ? `   ★ ${project.stars}` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 416 124" width="416" height="124" fill="none" role="img" aria-label="${escapeXml(project.name)}">
  <style>
    .sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  </style>

  <rect x="0.5" y="0.5" width="415" height="123" rx="7" fill="${t.fill}" fill-opacity="${t.fillOpacity}" stroke="${t.border}" stroke-opacity="${t.borderOpacity}" stroke-width="1" />

  <!-- Minimal GitHub repo icon -->
  <g transform="translate(16, 17)" stroke="${t.icon}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 2.5A1.5 1.5 0 0 1 3.5 1h7.5A1.5 1.5 0 0 1 12.5 2.5v9.5a1.5 1.5 0 0 1-1.5 1.5H3.5A1.5 1.5 0 0 1 2 12v-9.5Z" />
    <path d="M2 10h10.5" />
  </g>

  <!-- Repo name in GitHub link accent -->
  <text x="36" y="28.5" class="sans" fill="${t.title}" font-size="14" font-weight="600">${escapeXml(titleText)}</text>

  ${
    releaseTag
      ? `<g>
    <rect x="${pillX}" y="14.5" width="${pillWidth}" height="19" rx="9.5" fill="${t.pillFill}" fill-opacity="${t.pillFillOpacity}" stroke="${t.pillBorder}" stroke-opacity="${t.pillBorderOpacity}" stroke-width="1" />
    <text x="${pillX + pillWidth / 2}" y="27.5" text-anchor="middle" class="mono" fill="${t.pillText}" font-size="10.5" font-weight="500">${escapeXml(releaseTag)}</text>
  </g>`
      : ""
  }

  <!-- Clean 2-line description -->
  <text x="16" y="55" class="sans" fill="${t.desc}" font-size="12" font-weight="400">${escapeXml(lines[0] || "")}</text>
  ${
    lines[1]
      ? `<text x="16" y="73" class="sans" fill="${t.desc}" font-size="12" font-weight="400">${escapeXml(lines[1])}</text>`
      : ""
  }

  <!-- Subtle footer metadata (no divider line, native Primer rhythm) -->
  <circle cx="21" cy="102" r="4.5" fill="${accent}" />
  <text x="32" y="106" class="sans" fill="${t.meta}" font-size="11.5" font-weight="400">${escapeXml(langLabel)}${escapeXml(starChunk)}</text>
  <text x="400" y="106" text-anchor="end" class="mono" fill="${t.meta}" font-size="10.5">${escapeXml(updated)}</text>
</svg>
`;
}

export async function generateBento() {
  await mkdir(cardsDir, { recursive: true });

  const repos = await ghJson(`/users/${USERNAME}/repos?type=owner&sort=pushed&per_page=100`);
  const candidates = repos
    .filter((r) => !r.private && !r.fork && !r.archived && r.name.toLowerCase() !== USERNAME.toLowerCase())
    .sort((a, b) => {
      const scoreA = (a.description ? 3 : 0) + (a.stargazers_count > 0 ? 2 : 0);
      const scoreB = (b.description ? 3 : 0) + (b.stargazers_count > 0 ? 2 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0);
    })
    .slice(0, CARD_COUNT);

  const enriched = await Promise.all(
    candidates.map(async (repo) => {
      let latestRelease = "";
      try {
        const rels = await ghJson(`/repos/${USERNAME}/${repo.name}/releases?per_page=1`);
        if (rels[0] && !rels[0].draft) {
          latestRelease = rels[0].tag_name;
        }
      } catch {}
      return {
        name: repo.name,
        url: repo.html_url,
        description: repo.description || "",
        language: repo.language || "",
        stars: repo.stargazers_count || 0,
        pushedAt: repo.pushed_at || repo.updated_at || "",
        latestRelease,
      };
    }),
  );

  for (let i = 0; i < enriched.length; i++) {
    const idx = i + 1;
    await writeFile(path.join(cardsDir, `card-${idx}-dark.svg`), renderCardSvg(enriched[i], "dark"), "utf8");
    await writeFile(path.join(cardsDir, `card-${idx}-light.svg`), renderCardSvg(enriched[i], "light"), "utf8");
  }

  const cardLink = (proj, idx) =>
    `<a href="${proj.url}"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/cards/card-${idx}-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="./assets/cards/card-${idx}-light.svg" /><img alt="${escapeXml(proj.name)}" src="./assets/cards/card-${idx}-dark.svg" width="49%" /></picture></a>`;

  const row1 = enriched.slice(0, 2).map((p, i) => cardLink(p, i + 1)).join("&nbsp;");
  const row2 = enriched.slice(2, 4).map((p, i) => cardLink(p, i + 3)).join("&nbsp;");

  const bentoBlock = `<!-- BENTO-GRID:START -->
<div align="center">
  ${row1}
  <br />
  ${row2}
</div>
<!-- BENTO-GRID:END -->`;

  const readmePath = path.join(rootDir, "README.md");
  const readme = await readFile(readmePath, "utf8");
  if (/<!-- BENTO-GRID:START -->[\s\S]*?<!-- BENTO-GRID:END -->/.test(readme)) {
    const next = readme.replace(/<!-- BENTO-GRID:START -->[\s\S]*?<!-- BENTO-GRID:END -->/, bentoBlock);
    await writeFile(readmePath, next, "utf8");
  }

  return enriched;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateBento()
    .then((items) => console.log(JSON.stringify({ bentoCards: items.map((x) => `${x.name} (${x.latestRelease || "no-rel"})`) }, null, 2)))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
