export type Article = { title: string; url: string };

type DataPath = readonly (string | number)[];
type ExpectedType = "object" | "array" | "string";

export type ArticleValidationFailure = {
  ok: false;
  error: { stage: "data"; path: DataPath; expected: ExpectedType } & (
    | { code: "missing_field" }
    | { code: "type_mismatch"; actual: string }
  );
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mismatch(path: DataPath, expected: ExpectedType, value: unknown): ArticleValidationFailure {
  const actual = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  return { ok: false, error: { stage: "data", code: "type_mismatch", path, expected, actual } };
}

function missing(path: DataPath, expected: ExpectedType): ArticleValidationFailure {
  return { ok: false, error: { stage: "data", code: "missing_field", path, expected } };
}

/**
 * Returns fresh records containing only the card fields, or the first data
 * error. Does not mutate the decoded input, coerce values, or expose partial
 * results. URLs are checked only for string type.
 */
export function validateArticles(
  input: unknown,
): { ok: true; value: { articles: Article[] } } | ArticleValidationFailure {
  if (!isRecord(input)) return mismatch([], "object", input);
  if (!Object.hasOwn(input, "articles")) return missing(["articles"], "array");

  const { articles } = input;
  if (!Array.isArray(articles)) return mismatch(["articles"], "array", articles);

  const validated: Article[] = [];
  // Check in input order and title before url so the first error is predictable.
  for (const [index, article] of articles.entries()) {
    if (!isRecord(article)) return mismatch(["articles", index], "object", article);

    if (!Object.hasOwn(article, "title")) return missing(["articles", index, "title"], "string");
    const { title } = article;
    if (typeof title !== "string") return mismatch(["articles", index, "title"], "string", title);

    if (!Object.hasOwn(article, "url")) return missing(["articles", index, "url"], "string");
    const { url } = article;
    if (typeof url !== "string") return mismatch(["articles", index, "url"], "string", url);

    validated.push({ title, url });
  }

  return { ok: true, value: { articles: validated } };
}

/** Formats a pilot data path for display. Array indices are zero-based and an empty path denotes the root. */
export function formatDataPath(path: DataPath): string {
  return path.reduce<string>((text, segment) => {
    if (typeof segment === "number") return `${text}[${segment}]`;
    return text ? `${text}.${segment}` : segment;
  }, "") || "$";
}
