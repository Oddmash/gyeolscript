import { SourceError } from "./diagnostic.ts";
import { tokenize, type Token } from "./lexer.ts";

export type Expression =
  | { kind: "number"; value: number }
  | { kind: "binary"; operator: "+" | "*"; left: Expression; right: Expression };

export const parseProgram = (source: string): Expression[] => {
  const tokens = tokenize(source);
  let index = 0;
  const current = (): Token => tokens[index];
  const expect = (kind: Exclude<Token["kind"], "invalid">, message: string) => {
    const token = current();
    if (token.kind === "invalid") throw new SourceError(token.span.start, token.message);
    if (token.kind !== kind) throw new SourceError(token.span.start, message);
    index++;
    return token;
  };

  const primary = (): Expression => {
    if (current().kind === "(") {
      index++;
      const inner = sum();
      expect(")", 'Expected ")".');
      return inner;
    }
    const token = expect("number", "Expected a number or a parenthesized expression.");
    return { kind: "number", value: Number(token.text) };
  };

  const product = (): Expression => {
    let left = primary();
    while (current().kind === "*") {
      index++;
      left = { kind: "binary", operator: "*", left, right: primary() };
    }
    return left;
  };

  const sum = (): Expression => {
    let left = product();
    while (current().kind === "+") {
      index++;
      left = { kind: "binary", operator: "+", left, right: product() };
    }
    return left;
  };

  const expressions: Expression[] = [];
  do {
    expect("print", 'Expected "print".');
    expect("(", 'Expected "(" after "print".');
    const expression = sum();
    const close = expect(")", 'Expected ")" after the expression.');
    if (current().kind !== ";") {
      throw new SourceError(close.span.end, "Expected ';' after the statement.", "Add ';' here.");
    }
    index++;
    expressions.push(expression);
  } while (current().kind !== "eof");
  return expressions;
};
