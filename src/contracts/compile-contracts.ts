import { checkContract } from "./check-contract.ts";
import { emitContract } from "./emit-contract.ts";
import { parseContract } from "./parse-contract.ts";
import { validateContract } from "./validate-contract.ts";

/**
 * Checks the source once and returns a selector for reusable contracts.
 * Source or name errors throw before a host processes input. Validation
 * returns the first issue, while emission returns complete declaration text.
 */
export function compileContracts(source: string) {
  const declarations = checkContract(parseContract(source));

  return (name: string) => {
    const declaration = declarations.get(name);
    if (!declaration) throw new Error(`Unknown declaration "${name}".`);

    return {
      validate(input: unknown, root: readonly (string | number)[] = []) {
        return validateContract(declarations, declaration, input, root);
      },
      emit(target: "typescript" | "rust", outputName?: string) {
        return emitContract(declaration, target, outputName);
      },
    };
  };
}
