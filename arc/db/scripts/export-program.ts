/** Writes the generated season program to fitness-coach/program/arc-season-2026-27.json (readable, importable). */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildArcSeason } from "../../src/program/arc-season";

const out = join(__dirname, "..", "..", "..", "fitness-coach", "program", "arc-season-2026-27.json");
writeFileSync(out, JSON.stringify(buildArcSeason(), null, 2) + "\n");
console.log("wrote", out);
