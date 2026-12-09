import { readFileSync } from "node:fs";

const { matrix } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const jobs = Object.entries(matrix.platforms)
  .flatMap(([platform, targets]) =>
    targets.map(({ name, profile = "debug" }) => ({ platform, name, profile })));
console.log(JSON.stringify(jobs));
