import type { CheckedContract } from "./check-contract.ts";
import type { Declaration, ValueType } from "./parse-contract.ts";

type DataPath = readonly (string | number)[];
export type ContractIssue = { path: DataPath; message: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function actualType(value: unknown): string {
  if (value === null) return "null";
  return Array.isArray(value) ? "array" : typeof value;
}

/** Returns the first mismatch in declaration and input order without modifying the decoded JSON. */
export function validateContract(
  contracts: CheckedContract,
  declaration: Declaration,
  input: unknown,
  root: DataPath = [],
): ContractIssue | undefined {
  for (const segment of root) {
    if (!isObject(input) || !Object.hasOwn(input, segment)) {
      return { path: root, message: "Missing input field." };
    }
    input = input[segment];
  }

  function expect(path: DataPath, expected: string, value: unknown): ContractIssue {
    return { path, message: `Expected ${expected}, received ${actualType(value)}.` };
  }
  function validateType(type: ValueType, value: unknown, path: DataPath): ContractIssue | undefined {
    switch (type.kind) {
      case "named": {
        const name = type.name.text;
        if (name === "string") return typeof value === "string" ? undefined : expect(path, "string", value);
        const target = contracts.get(name);
        if (!target) throw new Error(`Unchecked type: ${name}`);
        return validateDeclaration(target, value, path);
      }
      case "array":
        if (!Array.isArray(value)) return expect(path, "array", value);
        for (const [index, item] of value.entries()) {
          const issue = validateType(type.item, item, [...path, index]);
          if (issue) return issue;
        }
        return undefined;
      case "map":
        if (!isObject(value)) return expect(path, "object", value);
        for (const [key, item] of Object.entries(value)) {
          const issue = validateType(type.item, item, [...path, key]);
          if (issue) return issue;
        }
        return undefined;
    }
  }
  function validateDeclaration(
    contract: Declaration,
    value: unknown,
    path: DataPath,
  ): ContractIssue | undefined {
    if (contract.kind === "enum") {
      const allowed = contract.values.map(({ text }) => text);
      if (typeof value !== "string" || !allowed.includes(value)) {
        return { path, message: `Expected one of ${allowed.map((item) => JSON.stringify(item)).join(", ")}.` };
      }
      return undefined;
    }
    if (!isObject(value)) return expect(path, "object", value);
    for (const field of contract.fields) {
      const key = field.name.text;
      const memberPath = [...path, key];
      if (!Object.hasOwn(value, key)) {
        if (!field.optional) return { path: memberPath, message: "Missing required field." };
        continue;
      }
      const issue = validateType(field.type, value[key], memberPath);
      if (issue) return issue;
    }
    if (!contract.open) {
      const allowed = new Set(contract.fields.map(({ name }) => name.text));
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) return { path: [...path, key], message: "Unknown field." };
      }
    }
    return undefined;
  }

  return validateDeclaration(declaration, input, root);
}

/** Formats JSON keys without losing their boundaries when a key contains punctuation. */
export function formatContractPath(path: DataPath): string {
  let display = "$";
  for (const segment of path) {
    if (typeof segment === "number") display += `[${segment}]`;
    else if (/^[A-Za-z_$][\w$]*$/.test(segment)) display += `.${segment}`;
    else display += `[${JSON.stringify(segment)}]`;
  }
  return display;
}
