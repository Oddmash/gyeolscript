import { readFileSync } from "node:fs";
import { checkContract } from "./contracts/check-contract.ts";
import { emitContract } from "./contracts/emit-contract.ts";
import { ContractSourceError, parseContract } from "./contracts/parse-contract.ts";
import { formatContractPath, validateContract } from "./contracts/validate-contract.ts";
import { decodeJson } from "./pilot/decode-json.ts";

function usage(): number {
  console.error([
    "Usage:",
    "  node src/contract-cli.ts check <contract.gyeol> <Type> <input.json> [<root-field>]",
    "  node src/contract-cli.ts emit <contract.gyeol> <Type> <typescript|rust> [<output-name>]",
  ].join("\n"));
  return 2;
}

function run(args: string[]): number {
  const [command, schema, type, argument, option] = args;
  if (
    args.length < 4 || args.length > 5 ||
    (command !== "check" && command !== "emit") ||
    (command === "emit" && argument !== "typescript" && argument !== "rust")
  ) return usage();

  try {
    const declarations = checkContract(parseContract(readFileSync(schema, "utf8")));
    const declaration = declarations.get(type);
    if (!declaration) throw new Error(`Unknown declaration "${type}".`);
    if (command === "emit" && (argument === "typescript" || argument === "rust")) {
      process.stdout.write(emitContract(declaration, argument, option));
      return 0;
    }

    // Source errors take precedence over input decoding or emitting any output.
    const decoded = decodeJson(readFileSync(argument, "utf8"));
    if (!decoded.ok) {
      console.error(`${argument}: [invalid_json] ${decoded.error.message}`);
      return 1;
    }
    const issue = validateContract(declarations, declaration, decoded.value, option === undefined ? [] : [option]);
    if (issue) {
      console.error(`${argument}: ${formatContractPath(issue.path)}: ${issue.message}`);
      return 1;
    }
    return 0;
  } catch (error) {
    if (error instanceof ContractSourceError) {
      const { line, column } = error.position;
      console.error(`${schema}:${line}:${column}: [${error.stage}] ${error.message}`);
    } else {
      console.error(error instanceof Error ? error.message : String(error));
    }
    return 2;
  }
}

process.exitCode = run(process.argv.slice(2));
