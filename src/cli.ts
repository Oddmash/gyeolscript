import { readFileSync } from "node:fs";
import { evaluate } from "./evaluator.ts";
import { SourceError } from "./lexer.ts";
import { parsePrint } from "./parser.ts";

const [command, file, ...extra] = process.argv.slice(2);
if (command !== "run" || !file || extra.length) {
  console.error("Usage: ops run <file.ops>");
  process.exitCode = 1;
} else {
  try {
    const source = readFileSync(file, "utf8");
    console.log(evaluate(parsePrint(source)));
  } catch (error) {
    if (error instanceof SourceError) {
      console.error(`${file}:${error.position.line}:${error.position.column}: ${error.message}`);
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    process.exitCode = 1;
  }
}
