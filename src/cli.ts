import { readFileSync } from "node:fs";
import { formatSourceError, SourceError } from "./diagnostic.ts";
import { evaluate } from "./evaluator.ts";
import { parseProgram } from "./parser.ts";

const [command, file, ...extra] = process.argv.slice(2);
if (command !== "run" || !file || extra.length) {
  console.error("Usage: node src/cli.ts run <file.gyeol>");
  process.exitCode = 1;
} else {
  let source = "";
  try {
    source = readFileSync(file, "utf8");
    const expressions = parseProgram(source);
    for (const expression of expressions) console.log(evaluate(expression));
  } catch (error) {
    if (error instanceof SourceError) {
      console.error(formatSourceError(source, file, error));
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exitCode = 1;
  }
}
