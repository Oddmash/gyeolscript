import { SourceError, type Position } from "../diagnostic.ts";

export type Token = { kind: "name" | "string" | "number" | "symbol" | "end"; text: string; at: Position };

const tokenPattern = /\s+|[A-Za-z_]\w*|-?(?:0|[1-9]\d*)(?:\.\d+)?|"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|==|[{}()[\].:,;=+!]/y;

/** Tokenizes trusted local service source and preserves one-based source positions. */
export function lexService(source: string): Token[] {
  const tokens: Token[] = [];
  let line = 1;
  let column = 1;
  const pattern = new RegExp(tokenPattern);
  while (pattern.lastIndex < source.length) {
    const at = { line, column };
    const match = pattern.exec(source);
    if (!match) throw new SourceError(at, "Unexpected service source token.");
    const [text] = match;
    if (/^\s/.test(text)) {
      const lines = text.split(/\r\n|\r|\n/);
      line += lines.length - 1;
      column = lines.length === 1 ? column + text.length : lines.at(-1)!.length + 1;
      continue;
    }
    const kind = text.startsWith('"') ? "string" : /^[A-Za-z_]/.test(text) ? "name" : /^-?\d/.test(text) ? "number" : "symbol";
    tokens.push({ kind, text, at });
    column += text.length;
  }
  tokens.push({ kind: "end", text: "", at: { line, column } });
  return tokens;
}
