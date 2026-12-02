export type Position = { line: number; column: number };

export class SourceError extends Error {
  readonly position: Position;
  readonly hint?: string;

  constructor(position: Position, message: string, hint?: string) {
    super(message);
    this.position = position;
    this.hint = hint;
  }
}

export const formatSourceError = (source: string, file: string, error: SourceError): string => {
  const { line, column } = error.position;
  const lineNumber = String(line);
  const excerpt = source.split(/\r\n|\r|\n/)[line - 1] ?? "";
  const padding = excerpt.slice(0, column - 1).replace(/[^\t]/g, " ");
  return [
    `${file}:${line}:${column}: ${error.message}`,
    `${lineNumber} | ${excerpt}`,
    `${" ".repeat(lineNumber.length)} | ${padding}^${error.hint ? ` ${error.hint}` : ""}`,
  ].join("\n");
};
