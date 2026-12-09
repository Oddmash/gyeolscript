import { z } from "zod";

export const inputSchema = z.object({
  articles: z.array(z.object({
    title: z.string(),
    url: z.string(),
  })),
});

type Article = z.infer<typeof inputSchema>["articles"][number];

/** Converts admitted rows in input order without changing the schema output. */
export function toCards(articles: readonly Article[]) {
  return articles.map(({ title, url }) => ({ label: title, href: url }));
}

const validate = (input: unknown) => inputSchema.safeParse(input);

function locate(input: unknown, path: readonly PropertyKey[]) {
  for (const key of path) {
    if (typeof input !== "object" || input === null || !Object.hasOwn(input, key)) return undefined;
    input = Reflect.get(input, key);
  }
  return input;
}

/**
 * Decodes the fixture, then checks its schema before mapping cards. Adapts
 * the first Zod issue to the pilot contract without altering schema admission.
 */
export function runBaseline(
  text: string,
  { check = validate, convert = toCards } = {},
) {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { ok: false, error: { stage: "json", code: "invalid_json", message: "Input is not valid JSON." } };
  }

  const parsed = check(input);
  if (parsed.success) return { ok: true, value: convert(parsed.data.articles) };

  const issue = parsed.error.issues[0];
  if (issue?.code !== "invalid_type") throw new Error("Unexpected issue for the fixed pilot schema.");

  // After JSON decoding, undefined here means the required property is absent.
  const value = locate(input, issue.path);
  const context = { stage: "data", path: issue.path, expected: issue.expected };
  if (value === undefined) return { ok: false, error: { ...context, code: "missing_field" } };
  const actual = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  return { ok: false, error: { ...context, code: "type_mismatch", actual } };
}
