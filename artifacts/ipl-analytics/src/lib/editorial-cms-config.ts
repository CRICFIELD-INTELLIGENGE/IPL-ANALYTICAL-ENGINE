// Dugout articles live in Supabase (project cricfield-new, table editorial.articles); edit and publish there.
// The publishable key is meant to be public: row-level security lets it read published articles only,
// through the public.editorial_index and public.editorial_article views.
export const EDITORIAL_CMS_URL = "https://tyzmedbpwvndgtxmzbxm.supabase.co/rest/v1";
export const EDITORIAL_CMS_KEY = "sb_publishable_FBBaSs1pk8IkSjCqle97Mw_r214JqvU";

export async function fetchEditorialCms<T>(query: string): Promise<T> {
  const res = await fetch(`${EDITORIAL_CMS_URL}/${query}`, { headers: { apikey: EDITORIAL_CMS_KEY } });
  if (!res.ok) throw new Error(`Editorial CMS request failed: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Every row of a list query: the CMS returns at most 1,000 rows per request, so page through it by id. */
export async function fetchEditorialCmsAll<T>(query: string, pageSize = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchEditorialCms<T[]>(`${query}&order=id&limit=${pageSize}&offset=${offset}`);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
