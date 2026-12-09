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
