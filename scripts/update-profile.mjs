import { generateBento } from "./generate-bento.mjs";
import { generatePulseWave } from "./generate-wave.mjs";

async function main() {
  const [bento, wave] = await Promise.all([
    generateBento(),
    generatePulseWave(),
  ]);

  console.log(
    JSON.stringify(
      {
        bentoCards: bento.map((p) => ({
          name: p.name,
          language: p.language,
          release: p.latestRelease || null,
          stars: p.stars,
        })),
        pulseWave: wave,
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
