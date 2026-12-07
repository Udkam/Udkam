import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const USERNAME = process.env.GITHUB_USER || "Udkam";
const TOKEN = process.env.GITHUB_TOKEN || "";
const MAX_RELEASES = 5;
const MAX_PROJECTS = 4;

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": `${USERNAME}-profile-updater`,
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function ghJson(endpoint) {
  const res = await fetch(`https://api.github.com${endpoint}`, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${endpoint} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

function escapeHtml(text = "") {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function truncate(text = "", max = 72) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatDate(iso = "") {
  return iso ? iso.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

async function main() {
  const repos = await ghJson(`/users/${USERNAME}/repos?type=owner&sort=pushed&per_page=100`);
  const publicRepos = repos.filter((r) => !r.private);
  const ownedCodeRepos = publicRepos.filter((r) => !r.fork && r.name.toLowerCase() !== USERNAME.toLowerCase());

  const totalStars = publicRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  // Fetch releases from recently pushed public repos
  const releaseLists = await Promise.all(
    ownedCodeRepos.slice(0, 12).map(async (repo) => {
      try {
        const rels = await ghJson(`/repos/${USERNAME}/${repo.name}/releases?per_page=3`);
        return rels
          .filter((rel) => !rel.draft)
          .map((rel) => ({
            repo: repo.name,
            tag: rel.tag_name,
            url: rel.html_url,
            date: formatDate(rel.published_at || rel.created_at),
            timestamp: Date.parse(rel.published_at || rel.created_at || 0),
          }));
      } catch {
        return [];
      }
    }),
  );

  const latestReleases = releaseLists
    .flat()
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, MAX_RELEASES);

  // Pick active projects (prefer non-archived repos with descriptions)
  const activeProjects = ownedCodeRepos
    .filter((r) => !r.archived)
    .sort((a, b) => {
      const scoreA = (a.description ? 2 : 0) + (a.stargazers_count > 0 ? 1 : 0);
      const scoreB = (b.description ? 2 : 0) + (b.stargazers_count > 0 ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return Date.parse(b.pushed_at || 0) - Date.parse(a.pushed_at || 0);
    })
    .slice(0, MAX_PROJECTS);

  const releasesHtml =
    latestReleases.length > 0
      ? latestReleases
          .map(
            (rel) =>
              `          <li><a href="${rel.url}"><strong>${escapeHtml(rel.repo)}</strong> <code>${escapeHtml(rel.tag)}</code></a> · ${rel.date}</li>`,
          )
          .join("\n")
      : `          <li><em>No public releases yet.</em></li>`;

  const projectsHtml = activeProjects
    .map((repo) => {
      const lang = repo.language ? ` · ${escapeHtml(repo.language)}` : "";
      const stars = repo.stargazers_count > 0 ? ` ★${repo.stargazers_count}` : "";
      const desc = repo.description
        ? `<br /><sub>${escapeHtml(truncate(repo.description, 78))}</sub>`
        : "";
      return `          <li><a href="${repo.html_url}"><strong>${escapeHtml(repo.name)}</strong></a>${lang}${stars}${desc}</li>`;
    })
    .join("\n");

  const tableBlock = `<!-- DYNAMIC-GRID:START -->
<table>
  <thead>
    <tr>
      <th align="left" width="50%">🚀 Latest Releases</th>
      <th align="left" width="50%">⚡ Active Projects</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top">
        <ul>
${releasesHtml}
        </ul>
      </td>
      <td valign="top">
        <ul>
${projectsHtml}
        </ul>
      </td>
    </tr>
  </tbody>
</table>
<!-- DYNAMIC-GRID:END -->`;

  // Update README.md
  const readmePath = path.join(rootDir, "README.md");
  const readme = await readFile(readmePath, "utf8");
  const updatedReadme = readme.replace(
    /<!-- DYNAMIC-GRID:START -->[\s\S]*?<!-- DYNAMIC-GRID:END -->/,
    tableBlock,
  );
  await writeFile(readmePath, updatedReadme, "utf8");

  console.log(
    JSON.stringify(
      {
        username: USERNAME,
        publicRepos: publicRepos.length,
        totalStars,
        releasesSynced: latestReleases.length,
        projectsSynced: activeProjects.length,
        syncedAt: new Date().toISOString().slice(0, 10),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
