import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

export type Article = {
  id: string;
  title: string;
  slug: string;
  tags: readonly string[];
  revision: number;
};

const maxArticles = 1_000;

/** Opens a versioned, single-writer store and validates every record before serving. */
export function openArticleStore(path: string, readArticle: (value: unknown) => Article) {
  let saved: unknown;
  try {
    saved = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") throw error;
    saved = { version: 1, articles: [] };
  }
  if (typeof saved !== "object" || saved === null || !("version" in saved) || saved.version !== 1 ||
    !("articles" in saved) || !Array.isArray(saved.articles) || saved.articles.length > maxArticles) {
    throw new Error("Unsupported article store format.");
  }

  const articles = new Map<string, Article>();
  const slugs = new Set<string>();
  for (const item of saved.articles) {
    const article = readArticle(item);
    if (articles.has(article.id) || slugs.has(article.slug)) throw new Error("Duplicate record in article store.");
    articles.set(article.id, article);
    slugs.add(article.slug);
  }

  return {
    get: (id: string) => articles.get(id),
    list: () => [...articles.values()],
    insert(article: Article): "created" | "conflict" | "full" {
      if (articles.has(article.id) || slugs.has(article.slug)) return "conflict";
      if (articles.size >= maxArticles) return "full";
      const temporary = `${path}.${randomUUID()}.tmp`;
      try {
        // Commit to disk before changing memory so a failed write leaves both views consistent.
        writeFileSync(temporary, JSON.stringify({ version: 1, articles: [...articles.values(), article] }), {
          flag: "wx",
          mode: 0o600,
          flush: true,
        });
        renameSync(temporary, path);
      } finally {
        rmSync(temporary, { force: true });
      }
      articles.set(article.id, article);
      slugs.add(article.slug);
      return "created";
    },
  };
}
