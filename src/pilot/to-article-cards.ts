import type { Article } from "./validate-articles.ts";

export type ArticleCard = { label: string; href: string };

/** Maps validated articles to new cards in input order without modifying the input. */
export function toArticleCards(articles: readonly Article[]): ArticleCard[] {
  return articles.map(({ title, url }) => ({ label: title, href: url }));
}
