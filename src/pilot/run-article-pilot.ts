import { decodeJson, type JsonDecodeFailure } from "./decode-json.ts";
import { toArticleCards, type ArticleCard } from "./to-article-cards.ts";
import { validateArticles, type ArticleValidationFailure } from "./validate-articles.ts";

type PilotSteps = {
  validate?: typeof validateArticles;
  convert?: typeof toArticleCards;
};

/**
 * Runs the internal Node data pipeline. A decode failure skips validation,
 * and conversion runs only after the entire list has passed validation.
 * Tests can supply steps to observe these call boundaries.
 */
export function runArticlePilot(
  text: string,
  { validate = validateArticles, convert = toArticleCards }: PilotSteps = {},
): { ok: true; value: ArticleCard[] } | JsonDecodeFailure | ArticleValidationFailure {
  const decoded = decodeJson(text);
  if (!decoded.ok) return decoded;

  const validated = validate(decoded.value);
  if (!validated.ok) return validated;

  return { ok: true, value: convert(validated.value.articles) };
}
