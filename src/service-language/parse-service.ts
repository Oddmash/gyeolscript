import { SourceError, type Position } from "../diagnostic.ts";
import { lexService } from "./lex-service.ts";

export type ScalarType = "string" | "boolean";
export type ServiceType = ScalarType | "record";
type Located = { at: Position };
export type Expr = Located & (
  | { kind: "literal"; value: string | boolean }
  | { kind: "name"; name: string }
  | { kind: "call"; name: string; args: Expr[] }
  | { kind: "record"; fields: { key: string; value: Expr }[] }
  | { kind: "not"; value: Expr }
  | { kind: "binary"; op: "+" | "=="; left: Expr; right: Expr }
);
export type Statement = Located & (
  | { kind: "let"; name: string; value: Expr }
  | { kind: "if"; condition: Expr; body: Statement[] }
  | { kind: "return"; value: Expr }
);
export type ServiceFunction = Located & {
  name: string;
  parameters: (Located & { name: string; type: ScalarType })[];
  returns: ServiceType;
  body: Statement[];
};

const reserved = new Set(["function", "let", "if", "return", "true", "false", "string", "boolean", "record"]);

/** Parses one service module. Name resolution and type checks are handled separately. */
export function parseService(source: string): ServiceFunction[] {
  const tokens = lexService(source);
  let index = 0;
  const peek = () => tokens[index];
  function take(text: string) {
    if (peek().text !== text) throw new SourceError(peek().at, `Expected "${text}".`);
    return tokens[index++];
  }
  function name() {
    const token = peek();
    if (token.kind !== "name" || reserved.has(token.text)) throw new SourceError(token.at, "Expected identifier.");
    index++;
    return token;
  }
  function list<T>(end: string, item: () => T): T[] {
    const values: T[] = [];
    if (peek().text !== end) {
      values.push(item());
      while (peek().text === ",") {
        take(",");
        values.push(item());
      }
    }
    take(end);
    return values;
  }
  function primary(): Expr {
    const token = peek();
    const { at } = token;
    if (token.text === "!") {
      take("!");
      return { kind: "not", value: primary(), at };
    }
    if (token.text === "(") {
      take("(");
      const value = expression();
      take(")");
      return value;
    }
    if (token.text === "{") {
      take("{");
      const fields = list("}", () => {
        const key = name().text;
        take(":");
        return { key, value: expression() };
      });
      return { kind: "record", fields, at };
    }
    if (token.kind === "string" || token.text === "true" || token.text === "false") {
      index++;
      return { kind: "literal", value: token.kind === "string" ? JSON.parse(token.text) : token.text === "true", at };
    }
    const identifier = name().text;
    if (peek().text !== "(") return { kind: "name", name: identifier, at };
    take("(");
    return { kind: "call", name: identifier, args: list(")", expression), at };
  }
  function concatenate(): Expr {
    let left = primary();
    while (peek().text === "+") {
      const { at } = take("+");
      left = { kind: "binary", op: "+", left, right: primary(), at };
    }
    return left;
  }
  function expression(): Expr {
    const left = concatenate();
    if (peek().text !== "==") return left;
    const { at } = take("==");
    return { kind: "binary", op: "==", left, right: concatenate(), at };
  }
  function block(): Statement[] {
    take("{");
    const body: Statement[] = [];
    while (peek().text !== "}") {
      const { text, at } = peek();
      if (text === "if") {
        take("if");
        take("(");
        const condition = expression();
        take(")");
        body.push({ kind: "if", condition, body: block(), at });
      } else if (text === "let") {
        take("let");
        const binding = name().text;
        take("=");
        body.push({ kind: "let", name: binding, value: expression(), at });
        take(";");
      } else if (text === "return") {
        take("return");
        body.push({ kind: "return", value: expression(), at });
        take(";");
      } else {
        throw new SourceError(at, 'Expected "let", "if", "return", or "}".');
      }
    }
    take("}");
    return body;
  }
  function declaredType(allowRecord: false): ScalarType;
  function declaredType(allowRecord: true): ServiceType;
  function declaredType(allowRecord: boolean): ServiceType {
    const { text, at } = peek();
    if (text === "string" || text === "boolean" || (allowRecord && text === "record")) {
      index++;
      return text;
    }
    throw new SourceError(at, "Unsupported type in this position.");
  }
  const functions: ServiceFunction[] = [];
  while (peek().kind !== "end") {
    const { at } = take("function");
    const identifier = name().text;
    take("(");
    const parameters = list(")", () => {
      const parameter = name();
      take(":");
      return { name: parameter.text, at: parameter.at, type: declaredType(false) };
    });
    take(":");
    functions.push({ name: identifier, at, parameters, returns: declaredType(true), body: block() });
  }
  if (!functions.length) throw new SourceError(peek().at, "Expected a function declaration.");
  return functions;
}
