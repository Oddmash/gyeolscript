import type { Position } from "../diagnostic.ts";

export type Name = { text: string; position: Position };
export type ValueType =
  | { kind: "named"; name: Name }
  | { kind: "array" | "map"; item: ValueType };
export type Field = { name: Name; optional: boolean; type: ValueType };
export type Declaration =
  | { kind: "record"; name: Name; open: boolean; fields: Field[] }
  | { kind: "enum"; name: Name; values: Name[] };

export class ContractSourceError extends Error {
  readonly stage: "parse" | "static";
  readonly position: Position;

  constructor(stage: "parse" | "static", position: Position, message: string) {
    super(message);
    this.stage = stage;
    this.position = position;
  }
}

/** Parses contract declarations and preserves 1-based source positions for diagnostics. */
export function parseContract(source: string): Declaration[] {
  const tokens: Name[] = [];
  let line = 1;
  let column = 1;
  for (const match of source.matchAll(/[A-Za-z][A-Za-z0-9]*|\r\n|[\r\n]|[^\S\r\n]|\S/gu)) {
    const text = match[0];
    if (text === "\r" || text === "\n" || text === "\r\n") {
      line++;
      column = 1;
      continue;
    }
    if (!/^\s$/u.test(text)) tokens.push({ text, position: { line, column } });
    column += text.length;
  }
  const end = { text: "", position: { line, column } };
  let index = 0;
  const current = () => tokens[index] ?? end;

  function fail(message: string): never {
    throw new ContractSourceError("parse", current().position, message);
  }
  function consume(text: string): boolean {
    if (current().text !== text) return false;
    index++;
    return true;
  }
  function expect(text: string): void {
    if (!consume(text)) fail(`Expected "${text}".`);
  }
  function name(pattern: RegExp, description: string): Name {
    const token = current();
    if (!pattern.test(token.text)) fail(`Expected ${description}.`);
    index++;
    return token;
  }
  function valueType(): ValueType {
    const reference = name(/^[A-Za-z][A-Za-z0-9]*$/, "a type name");
    let type: ValueType = { kind: "named", name: reference };
    if (reference.text === "map") {
      expect("<");
      type = { kind: "map", item: valueType() };
      expect(">");
    }
    while (consume("[")) {
      expect("]");
      type = { kind: "array", item: type };
    }
    return type;
  }

  const declarations: Declaration[] = [];
  while (current() !== end) {
    if (consume("contract")) {
      const declaration = name(/^[A-Z][A-Za-z0-9]*$/, "a contract name");
      const open = consume("open");
      const fields: Field[] = [];
      expect("{");
      while (!consume("}")) {
        const field = name(/^[a-z][A-Za-z0-9]*$/, "a field name");
        const optional = consume("?");
        expect(":");
        fields.push({ name: field, optional, type: valueType() });
        expect(";");
      }
      declarations.push({ kind: "record", name: declaration, open, fields });
    } else if (consume("enum")) {
      const declaration = name(/^[A-Z][A-Za-z0-9]*$/, "an enum name");
      const values: Name[] = [];
      expect("{");
      do {
        values.push(name(/^[a-z][A-Za-z0-9]*$/, "an enum value"));
        expect(";");
      } while (!consume("}"));
      declarations.push({ kind: "enum", name: declaration, values });
    } else {
      fail('Expected "contract" or "enum".');
    }
  }
  if (declarations.length === 0) fail("Expected a declaration.");
  return declarations;
}
