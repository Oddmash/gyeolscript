import type { Position } from "../diagnostic.ts";

export type SourceSpan = { start: Position; end: Position };
type SourceArgument = { kind: "raw" } | { kind: "validated" };
export type PilotProgram<Argument extends SourceArgument = SourceArgument> = {
  argument: Argument;
  span: SourceSpan;
};
export type ParseFailure = {
  ok: false;
  error: { stage: "parse"; code: "unexpected_token"; span: SourceSpan; message: string };
};

/** Parses the isolated P2 expression without checking types or inspecting host input. */
export function parsePilotSource(source: string): { ok: true; value: PilotProgram } | ParseFailure {
  const tokens = Array.from(source.matchAll(/[A-Za-z_][A-Za-z_0-9]*|[^ \t\r\n]/g), (match) => ({
    text: match[0],
    offset: match.index,
  }));
  let cursor = 0;

  function position(offset: number): Position {
    const lines = source.slice(0, offset).split(/\r\n|\r|\n/);
    return { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 };
  }

  function span(start: number, end: number): SourceSpan {
    return { start: position(start), end: position(end) };
  }

  function consume(text: string) {
    const token = tokens[cursor];
    if (token?.text !== text) return undefined;
    cursor++;
    return token;
  }

  function unexpected(expected: string): ParseFailure {
    const token = tokens[cursor];
    const start = token?.offset ?? source.length;
    return {
      ok: false,
      error: {
        stage: "parse",
        code: "unexpected_token",
        span: span(start, start + (token?.text.length ?? 0)),
        message: `Expected ${expected}.`,
      },
    };
  }

  const call = consume("cards");
  if (!call) return unexpected('"cards"');
  if (!consume("(")) return unexpected('"(" after "cards"');

  let argument: SourceArgument;
  if (consume("input")) {
    argument = { kind: "raw" };
  } else if (consume("validate")) {
    if (!consume("(")) return unexpected('"(" after "validate"');
    if (!consume("input")) return unexpected('"input"');
    if (!consume(")")) return unexpected('")" after "input"');
    argument = { kind: "validated" };
  } else {
    return unexpected('"input" or "validate(input)"');
  }

  const close = consume(")");
  if (!close) return unexpected('")" after the card argument');
  if (!consume(";")) return unexpected('";" after the card call');
  if (tokens[cursor]) return unexpected("the end of the program");

  // The call span excludes the terminator so the static error points to the expression.
  return { ok: true, value: { argument, span: span(call.offset, close.offset + 1) } };
}
