export type Position = { line: number; column: number };
type Span = { start: Position; end: Position };
type TokenKind = "print" | "number" | "+" | "*" | "(" | ")" | "eof";
export type Token = { kind: TokenKind; text: string; span: Span };

export class SourceError extends Error {
  readonly position: Position;

  constructor(position: Position, message: string) {
    super(message);
    this.position = position;
  }
}

export const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  let offset = 0;
  let line = 1;
  let column = 1;
  const position = (): Position => ({ line, column });
  const emit = (kind: TokenKind, text: string): void => {
    const start = position();
    offset += text.length;
    column += text.length;
    tokens.push({ kind, text, span: { start, end: position() } });
  };

  while (offset < source.length) {
    const char = source.charAt(offset);
    if (char === "\r" || char === "\n") {
      offset += char === "\r" && source.charAt(offset + 1) === "\n" ? 2 : 1;
      line++;
      column = 1;
      continue;
    }
    if (char === " " || char === "\t") {
      offset++;
      column++;
      continue;
    }
    if (char === "+" || char === "*" || char === "(" || char === ")") {
      emit(char, char);
      continue;
    }
    if (/[0-9]/.test(char)) {
      let end = offset + 1;
      while (/[0-9]/.test(source.charAt(end))) end++;
      emit("number", source.slice(offset, end));
      continue;
    }
    if (/[a-zA-Z_]/.test(char)) {
      let end = offset + 1;
      while (/[\w]/.test(source.charAt(end))) end++;
      const name = source.slice(offset, end);
      if (name !== "print") throw new SourceError(position(), `Unknown word "${name}"`);
      emit("print", name);
      continue;
    }
    throw new SourceError(position(), `Unexpected character "${char}"`);
  }
  emit("eof", "");
  return tokens;
};
