# Dugout articles: the CMS is the source of truth

The live site no longer reads `index.json`, `articles/` or `evidence/` from this folder. It reads
**published** articles from Supabase (project `cricfield-new`, table `editorial.articles`).

- **Publish / unpublish:** in the Supabase dashboard, Table Editor, schema `editorial`, table `articles`,
  set the `published` column to `published` (or back to `review`). (The column was renamed from `status` on 2026-12-09.) The site picks it up on the next page load; no deploy needed.
- **Edit text:** edit the `article` JSON column of that row.
- All 1,002 articles were published on 2026-12-10. Only `published` rows can be read with the site's public key (row-level security plus the
  `public.editorial_index` / `public.editorial_article` views). Drafts never reach the browser.
- Article pages get their own `<title>`, crawlable text and sitemap entry at build time, so redeploy after
  publishing for search engines to see a new article.

The files here are the engine's working copy (imported once into the CMS on 2026-12-09). The scripts in
`scripts/editorial/` still read and write them; anything they produce has to be uploaded to the CMS
before it shows on the site.
