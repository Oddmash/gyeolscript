import type { Declaration } from "./parse-contract.ts";

const rustKeywords = new Set([
  "as", "async", "await", "become", "box", "break", "const", "continue", "crate",
  "do", "dyn", "else", "enum", "extern", "false", "final", "fn", "for", "gen",
  "if", "impl", "in", "let", "loop", "macro", "match", "mod", "move", "mut",
  "override", "priv", "pub", "ref", "return", "self", "static", "struct", "super",
  "trait", "true", "try", "type", "typeof", "union", "unsafe", "unsized", "use",
  "virtual", "where", "while", "yield",
]);

function rustMember(name: string): string {
  const field = name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  if (rustKeywords.has(field)) throw new Error(`Unsupported Rust field name "${name}".`);
  return field;
}

/**
 * Emits one standalone declaration for a string enum or closed required
 * string record. Unsupported shapes fail before a caller can write output.
 */
export function emitContract(
  declaration: Declaration,
  target: "typescript" | "rust",
  name = declaration.name.text,
): string {
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name) || (target === "rust" && name === "Self")) {
    throw new Error(`Invalid declaration name "${name}".`);
  }

  if (declaration.kind === "enum") {
    const values = declaration.values.map((value) => value.text);
    if (target === "typescript") {
      return `export type ${name} = ${values.map((value) => JSON.stringify(value)).join(" | ")};\n`;
    }
    if (values.includes("self")) throw new Error('Unsupported Rust enum member "self".');
    const lowercase = values.every((value) => value === value.toLowerCase());
    const variants = values.map((value) => {
      const rename = lowercase ? "" : `    #[serde(rename = ${JSON.stringify(value)})]\n`;
      return `${rename}    ${value.charAt(0).toUpperCase()}${value.slice(1)},\n`;
    }).join("");
    const renameAll = lowercase ? '#[serde(rename_all = "lowercase")]\n' : "";
    return `#[derive(Debug, Clone, Copy, PartialEq, Eq, ::serde::Deserialize)]\n${renameAll}pub enum ${name} {\n${variants}}\n`;
  }

  if (declaration.open || declaration.fields.some(
    (field) => field.optional || field.type.kind !== "named" || field.type.name.text !== "string",
  )) {
    throw new Error("Declaration output supports only closed records with required string fields.");
  }

  if (target === "typescript") {
    const fields = declaration.fields.map((field) => `  ${field.name.text}: string;\n`).join("");
    return `export interface ${name} {\n${fields}}\n`;
  }

  const fields = declaration.fields
    .map(({ name: field }) => `    ${rustMember(field.text)}: String,\n`).join("");
  return `#[derive(Debug, ::serde::Deserialize)]\n#[serde(rename_all = "camelCase", deny_unknown_fields)]\nstruct ${name} {\n${fields}}\n`;
}
