import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const assetsDir = path.join(rootDir, "assets");

const USERNAME = process.env.GITHUB_USER || "Udkam";
const TOKEN = process.env.GITHUB_TOKEN || "";

const CYCLE_SEC = 7.2;

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

// Transparent Primer-native wave palettes (works cleanly on Dark Dimmed, Dark Default, Light)
const PALETTES = {
  dark: {
    fill: "#ffffff",
    fillOpacity: "0.024",
    border: "#8b949e",
    borderOpacity: "0.28",
    text: "#7d8590",
    beamColor: "#58a6ff",
    beamPeakOpacity: "0.12",
    base: ["rgba(139,148,158,0.13)", "#0e4429", "#006d32", "#26a641", "#39d353"],
    peak: ["rgba(88,166,255,0.22)", "#1e7a5a", "#17a98c", "#38bdf8", "#7dd3fc"],
  },
  light: {
    fill: "#ffffff",
    fillOpacity: "0.55",
    border: "#d0d7de",
    borderOpacity: "0.95",
    text: "#656d76",
    beamColor: "#0969da",
    beamPeakOpacity: "0.10",
    base: ["rgba(175,184,193,0.25)", "#9be9a8", "#40c463", "#30a14e", "#216e39"],
    peak: ["rgba(9,105,218,0.18)", "#56d3b4", "#22b8cf", "#0ea5e9", "#0284c7"],
  },
};

async function fetchContributionCalendar() {
  if (!TOKEN) {
    throw new Error("GITHUB_TOKEN is required to query GraphQL contributionCalendar.");
  }

  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                contributionLevel
                date
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": `${USERNAME}-wave-generator`,
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });

  if (!res.ok) {
    throw new Error(`GraphQL request failed: ${res.status} ${res.statusText}`);
  }
  const payload = await res.json();
  if (payload.errors?.length) {
    throw new Error(`GraphQL errors: ${JSON.stringify(payload.errors)}`);
  }

  const cal = payload.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) {
    throw new Error(`No contributionCalendar found for ${USERNAME}`);
  }
  return cal;
}

function buildWaveSvg(cal, themeName) {
  const p = PALETTES[themeName];
  const weeks = cal.weeks || [];
  const cols = weeks.length;
  const rows = 7;

  const cellSize = 11.5;
  const gap = 3.5;
  const step = cellSize + gap;
  const padX = 27;
  const padTop = 20;
  const gridW = cols * step - gap;
  const gridH = rows * step - gap;
  const width = Math.round(gridW + padX * 2);
  const height = Math.round(gridH + padTop + 38);

  const sweepTravelSec = 4.4;
  const colStepSec = sweepTravelSec / Math.max(1, cols - 1);
  const rowStepSec = 0.028;

  const rects = [];
  for (let c = 0; c < cols; c++) {
    const days = weeks[c].contributionDays || [];
    for (let r = 0; r < Math.min(rows, days.length); r++) {
      const lvl = LEVEL_MAP[days[r].contributionLevel] ?? (days[r].contributionCount > 0 ? 1 : 0);
      const x = (padX + c * step).toFixed(1);
      const y = (padTop + r * step).toFixed(1);
      const delay = (c * colStepSec + r * rowStepSec).toFixed(3);
      rects.push(
        `<rect class="c l${lvl}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="2.4" style="animation-delay:${delay}s" />`,
      );
    }
  }

  const formattedTotal = Number(cal.totalContributions || 0).toLocaleString("en-US");
  const footerY = height - 13;
  const legendStart = width - padX - 134;

  const legendBoxes = p.base
    .map(
      (col, idx) =>
        `<rect x="${32 + idx * 14}" y="0" width="9.5" height="9.5" rx="2.2" fill="${col}" />`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" role="img" aria-label="${formattedTotal} GitHub contributions with pulse sweep wave">
  <defs>
    <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${p.beamColor}" stop-opacity="0" />
      <stop offset="45%" stop-color="${p.beamColor}" stop-opacity="${p.beamPeakOpacity}" />
      <stop offset="55%" stop-color="#34d399" stop-opacity="${p.beamPeakOpacity}" />
      <stop offset="100%" stop-color="#34d399" stop-opacity="0" />
    </linearGradient>
    <clipPath id="gridClip">
      <rect x="${padX - 4}" y="${padTop - 4}" width="${gridW + 8}" height="${gridH + 8}" rx="6" />
    </clipPath>
  </defs>

  <style>
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .c {
      transform-box: fill-box;
      transform-origin: center;
      animation-duration: ${CYCLE_SEC}s;
      animation-iteration-count: infinite;
      animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
    }
    .l0 { fill: ${p.base[0]}; animation-name: pulse0; }
    .l1 { fill: ${p.base[1]}; animation-name: pulse1; }
    .l2 { fill: ${p.base[2]}; animation-name: pulse2; }
    .l3 { fill: ${p.base[3]}; animation-name: pulse3; }
    .l4 { fill: ${p.base[4]}; animation-name: pulse4; }

    @keyframes pulse0 {
      0%, 100% { fill: ${p.base[0]}; transform: scale(1); }
      5% { fill: ${p.peak[0]}; transform: scale(1.05); }
      14% { fill: ${p.base[0]}; transform: scale(1); }
    }
    @keyframes pulse1 {
      0%, 100% { fill: ${p.base[1]}; transform: translateY(0) scale(1); }
      5% { fill: ${p.peak[1]}; transform: translateY(-1.0px) scale(1.12); }
      15% { fill: ${p.base[1]}; transform: translateY(0) scale(1); }
    }
    @keyframes pulse2 {
      0%, 100% { fill: ${p.base[2]}; transform: translateY(0) scale(1); }
      5% { fill: ${p.peak[2]}; transform: translateY(-1.3px) scale(1.16); }
      16% { fill: ${p.base[2]}; transform: translateY(0) scale(1); }
    }
    @keyframes pulse3 {
      0%, 100% { fill: ${p.base[3]}; transform: translateY(0) scale(1); }
      5% { fill: ${p.peak[3]}; transform: translateY(-1.6px) scale(1.20); }
      17% { fill: ${p.base[3]}; transform: translateY(0) scale(1); }
    }
    @keyframes pulse4 {
      0%, 100% { fill: ${p.base[4]}; transform: translateY(0) scale(1); }
      5% { fill: ${p.peak[4]}; transform: translateY(-1.8px) scale(1.24); }
      18% { fill: ${p.base[4]}; transform: translateY(0) scale(1); }
    }

    .beam {
      animation: sweepBeam ${CYCLE_SEC}s linear infinite;
    }
    @keyframes sweepBeam {
      0% { transform: translateX(-120px) skewX(-12deg); opacity: 0; }
      4% { opacity: 1; }
      62% { transform: translateX(${width + 60}px) skewX(-12deg); opacity: 1; }
      68%, 100% { transform: translateX(${width + 60}px) skewX(-12deg); opacity: 0; }
    }
  </style>

  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="7" fill="${p.fill}" fill-opacity="${p.fillOpacity}" stroke="${p.border}" stroke-opacity="${p.borderOpacity}" stroke-width="1" />

  <g clip-path="url(#gridClip)">
    <rect class="beam" x="0" y="${padTop - 8}" width="110" height="${gridH + 16}" fill="url(#beamGrad)" />
  </g>

  <g>
    ${rects.join("\n    ")}
  </g>

  <text x="${padX}" y="${footerY}" class="mono" fill="${p.text}" font-size="10.5" letter-spacing="0.3">${formattedTotal} CONTRIBUTIONS · LAST 12 MONTHS</text>

  <g transform="translate(${legendStart}, ${footerY - 8.5})">
    <text x="0" y="8" class="mono" fill="${p.text}" font-size="10">Less</text>
    ${legendBoxes}
    <text x="106" y="8" class="mono" fill="${p.text}" font-size="10">More</text>
  </g>
</svg>
`;
}

export async function generatePulseWave() {
  await mkdir(assetsDir, { recursive: true });
  const cal = await fetchContributionCalendar();

  const darkSvg = buildWaveSvg(cal, "dark");
  const lightSvg = buildWaveSvg(cal, "light");

  await writeFile(path.join(assetsDir, "wave-dark.svg"), darkSvg, "utf8");
  await writeFile(path.join(assetsDir, "wave-light.svg"), lightSvg, "utf8");

  return {
    totalContributions: cal.totalContributions,
    cols: (cal.weeks || []).length,
    rows: 7,
    darkBytes: Buffer.byteLength(darkSvg, "utf8"),
    lightBytes: Buffer.byteLength(lightSvg, "utf8"),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generatePulseWave()
    .then((summary) => console.log(JSON.stringify(summary, null, 2)))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
