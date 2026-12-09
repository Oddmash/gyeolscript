import { readFileSync } from "node:fs";
import type { Article } from "./article.generated.ts";

const catalog: { articles: Article[] } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const routes = catalog.articles.map(({ title, slug }) => ({
  label: title,
  href: `/articles/${encodeURIComponent(slug)}`,
}));
console.log(JSON.stringify(routes));
