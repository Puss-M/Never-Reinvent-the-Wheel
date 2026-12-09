// Run from the repository root after npm run build. Prints deterministic Markdown.
import { readFile, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { compareCase } from "../dist/benchmark/comparison.js";
import { loadSnapshot } from "../dist/audit.js";
import { benchmarkCaseSchema } from "../dist/types.js";

const rows = [];
for (const file of (await readdir("benchmark/cases")).filter(x => x.endsWith(".json")).sort()) {
  const path = resolve("benchmark/cases", file);
  const c = benchmarkCaseSchema.parse(JSON.parse(await readFile(path, "utf8")));
  rows.push(compareCase(c, await loadSnapshot(resolve(dirname(path), c.snapshot))));
}
const labelled = rows.filter(r => r.nrtwHits !== null);
console.log("# Captured-candidate ranking comparison\n");
console.log("Development fixtures, not a held-out test. Same GitHub candidates per case, frozen at capture time. Stars descending approximates a familiar popularity sort, **not GitHub Best Match**; ties use repository name, missing stars sort last. nrtw uses its displayed leaderboard (not its gated primary recommendation). A hit is an exact owner/repo for qualified labels, or an exact repository basename for unqualified labels, ignoring case. Without an acceptable label, retrieval is unscored. Existing labels may omit valid alternatives. Neither ranker can recover uncaptured results.\n");
console.log("| Metric | nrtw | Stars | nrtw wins / losses / ties |\n|---|---:|---:|---|");
for (const [i, name] of ["Top-1", "Hit@3"].entries()) {
  const wins = labelled.filter(r => r.nrtwHits[i] && !r.starsHits[i]).length;
  const losses = labelled.filter(r => !r.nrtwHits[i] && r.starsHits[i]).length;
  const count = key => labelled.filter(r => r[key][i]).length;
  console.log(`| ${name} | ${count("nrtwHits")}/${labelled.length} | ${count("starsHits")}/${labelled.length} | ${wins} / ${losses} / ${labelled.length-wins-losses} |`);
}
console.log(`\nDecision abstentions on this subset: nrtw ${rows.filter(r=>r.abstained).length}/${rows.length}; stars: not applicable (ranks, never decides). This does not measure retrieval recall or live-market superiority.\n`);
console.log("| Case | Pool | nrtw top three | Stars top three | nrtw 1/3 | Stars 1/3 |\n|---|---:|---|---|---|---|");
const hits = x => x ? x.map(h => h ? "✓" : "✗").join(" / ") : "unscored";
for (const r of rows) console.log(`| ${r.id} | ${r.size} | ${r.nrtw.join(", ")} | ${r.stars.join(", ")} | ${hits(r.nrtwHits)} | ${hits(r.starsHits)} |`);
