import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const USERNAME = process.env.GITHUB_USER || "Udkam";
const TOKEN = process.env.GITHUB_TOKEN || "";
const MAX_RELEASES = 5;
const MAX_COMMITS = 5;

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

function truncate(text = "", max = 46) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatDate(iso = "") {
  return iso ? iso.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

async function main() {
  const repos = await ghJson(`/users/${USERNAME}/repos?type=owner&sort=pushed&per_page=100`);
  const codeRepos = repos.filter(
    (r) => !r.private && !r.fork && r.name.toLowerCase() !== USERNAME.toLowerCase(),
  );

  // 1. Cross-repo Latest Releases
  const releaseLists = await Promise.all(
    codeRepos.slice(0, 12).map(async (repo) => {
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

  // 2. Cross-repo Recent Commits (latest commits across recently pushed public code repos)
  const commitLists = await Promise.all(
    codeRepos.slice(0, 8).map(async (repo) => {
      try {
        const commits = await ghJson(`/repos/${USERNAME}/${repo.name}/commits?per_page=3`);
        return commits
          .filter((c) => c?.commit?.message && !/^Merge (pull request|branch)/i.test(c.commit.message))
          .map((c) => {
            const firstLine = c.commit.message.split(/\r?\n/)[0].trim();
            const iso = c.commit.author?.date || c.commit.committer?.date || "";
            return {
              repo: repo.name,
              sha: (c.sha || "").slice(0, 7),
              message: firstLine,
              url: c.html_url,
              date: formatDate(iso),
              timestamp: Date.parse(iso || 0),
            };
          });
      } catch {
        return [];
      }
    }),
  );

  // Keep variety: sort globally by time, cap at 2 commits per repo so one repo doesn't dominate
  const repoSeen = new Map();
  const recentCommits = [];
  for (const item of commitLists.flat().sort((a, b) => b.timestamp - a.timestamp)) {
    const count = repoSeen.get(item.repo) || 0;
    if (count >= 2) continue;
    repoSeen.set(item.repo, count + 1);
    recentCommits.push(item);
    if (recentCommits.length >= MAX_COMMITS) break;
  }

  const releasesHtml =
    latestReleases.length > 0
      ? latestReleases
          .map(
            (rel) =>
              `          <li><a href="${rel.url}"><strong>${escapeHtml(rel.repo)}</strong> <code>${escapeHtml(rel.tag)}</code></a> · ${rel.date}</li>`,
          )
          .join("\n")
      : `          <li><em>No public releases yet.</em></li>`;

  const commitsHtml =
    recentCommits.length > 0
      ? recentCommits
          .map(
            (c) =>
              `          <li><a href="${c.url}"><strong>${escapeHtml(c.repo)}</strong></a> · ${escapeHtml(truncate(c.message, 44))} <sub>(${c.date})</sub></li>`,
          )
          .join("\n")
      : `          <li><em>No recent public commits yet.</em></li>`;

  const tableBlock = `<!-- DYNAMIC-GRID:START -->
<table>
  <thead>
    <tr>
      <th align="left" width="50%">Latest Releases</th>
      <th align="left" width="50%">Recent Commits</th>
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
${commitsHtml}
        </ul>
      </td>
    </tr>
  </tbody>
</table>
<!-- DYNAMIC-GRID:END -->`;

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
        releasesSynced: latestReleases.length,
        commitsSynced: recentCommits.length,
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
