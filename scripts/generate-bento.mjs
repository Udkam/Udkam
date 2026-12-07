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

const THEMES = {
  dark: {
    bgTop: "#11161f",
    bgBottom: "#0c1017",
    border: "#262d38",
    highlight: "#ffffff",
    highlightOpacity: "0.09",
    title: "#f0f6fc",
    desc: "#9aa5b4",
    meta: "#7d8590",
    pillBg: "#172133",
    pillBorder: "#2b4366",
    pillText: "#79c0ff",
    arrow: "#6e7681",
    icon: "#8b949e",
  },
  light: {
    bgTop: "#ffffff",
    bgBottom: "#f7f9fc",
    border: "#d0d7de",
    highlight: "#ffffff",
    highlightOpacity: "0.9",
    title: "#1f2328",
    desc: "#57606a",
    meta: "#6e7781",
    pillBg: "#ddf4ff",
    pillBorder: "#80ccff",
    pillText: "#0969da",
    arrow: "#8c959f",
    icon: "#57606a",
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
  // CJK / full-width characters take roughly 2.05x Latin width
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return 2.05;
  }
  return 1;
}

function wrapLines(text = "", maxUnits = 46, maxLines = 2) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return ["No description provided."];

  const lines = [];
  let current = "";
  let units = 0;

  for (const ch of clean) {
    const w = charVisualWidth(ch);
    if (units + w > maxUnits) {
      // Try clean word break for ASCII text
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
  const accent = LANG_COLORS[project.language] || (themeName === "dark" ? "#38bdf8" : "#0969da");
  const lines = wrapLines(project.description, 54, 2);
  const titleText = project.name.length > 34 ? `${project.name.slice(0, 33)}…` : project.name;
  const updated = (project.pushedAt || "").slice(0, 10);

  // Release badge pill on top right
  const releaseTag = project.latestRelease || "";
  const pillWidth = releaseTag ? Math.max(58, releaseTag.length * 7.2 + 20) : 0;
  const pillX = 414 - pillWidth;

  const langLabel = project.language || "Research";
  const starChunk = project.stars > 0 ? `   ★ ${project.stars}` : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 432 142" width="432" height="142" fill="none" role="img" aria-label="${escapeXml(project.name)}">
  <defs>
    <linearGradient id="cardBg" x1="0" y1="0" x2="0" y2="142" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${t.bgTop}" />
      <stop offset="100%" stop-color="${t.bgBottom}" />
    </linearGradient>
    <linearGradient id="topAccent" x1="18" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.9" />
      <stop offset="100%" stop-color="${accent}" stop-opacity="0" />
    </linearGradient>
    <clipPath id="cardClip">
      <rect x="0.5" y="0.5" width="431" height="141" rx="12" />
    </clipPath>
  </defs>
  <style>
    .sans { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", Helvetica, Arial, sans-serif; }
    .mono { font-family: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace; }
  </style>

  <g clip-path="url(#cardClip)">
    <rect x="0.5" y="0.5" width="431" height="141" rx="12" fill="url(#cardBg)" />
    <!-- Top subtle language accent hairline -->
    <rect x="0" y="0" width="210" height="2" fill="url(#topAccent)" />
    <!-- Subtle inner top glass highlight -->
    <line x1="14" y1="1.5" x2="418" y2="1.5" stroke="${t.highlight}" stroke-opacity="${t.highlightOpacity}" stroke-width="1" />
  </g>
  <rect x="0.75" y="0.75" width="430.5" height="140.5" rx="11.75" stroke="${t.border}" stroke-width="1.2" />

  <!-- Repo icon -->
  <g transform="translate(18, 22)" stroke="${t.icon}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 2.5A1.5 1.5 0 0 1 3.5 1h8A1.5 1.5 0 0 1 13 2.5v10a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 2 12.5v-10Z" />
    <path d="M2 10.5h11" />
  </g>

  <!-- Repo title -->
  <text x="39" y="34" class="sans" fill="${t.title}" font-size="14.5" font-weight="650" letter-spacing="-0.2">${escapeXml(titleText)}</text>

  ${
    releaseTag
      ? `<g>
    <rect x="${pillX}" y="18" width="${pillWidth}" height="21" rx="10.5" fill="${t.pillBg}" stroke="${t.pillBorder}" stroke-width="1" />
    <text x="${pillX + pillWidth / 2}" y="32" text-anchor="middle" class="mono" fill="${t.pillText}" font-size="10.5" font-weight="600">${escapeXml(releaseTag)}</text>
  </g>`
      : `<text x="412" y="33" text-anchor="end" class="sans" fill="${t.arrow}" font-size="14">↗</text>`
  }

  <!-- Description (2 lines max, CJK-safe wrapped) -->
  <text x="18" y="65" class="sans" fill="${t.desc}" font-size="12.5" font-weight="400">${escapeXml(lines[0] || "")}</text>
  ${
    lines[1]
      ? `<text x="18" y="85" class="sans" fill="${t.desc}" font-size="12.5" font-weight="400">${escapeXml(lines[1])}</text>`
      : ""
  }

  <!-- Bottom divider & metadata -->
  <line x1="18" y1="106" x2="414" y2="106" stroke="${t.border}" stroke-opacity="0.55" stroke-width="1" />
  <circle cx="23" cy="123" r="4.5" fill="${accent}" />
  <text x="35" y="127" class="sans" fill="${t.meta}" font-size="11.5" font-weight="500">${escapeXml(langLabel)}${escapeXml(starChunk)}</text>
  <text x="414" y="127" text-anchor="end" class="mono" fill="${t.meta}" font-size="11">Updated ${escapeXml(updated)} ↗</text>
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

  // Build borderless 2x2 clickable Bento grid HTML for README.md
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
