import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { normalizeSiteOrigin, pageMetadata } from '@/lib/site-seo';

/** Client navigation metadata only; social crawlers still need prerendered HTML. */
export function RouteMetadata() {
  const [location] = useLocation();
  useEffect(() => {
    // The article renderer owns its specific metadata and restores it on unmount.
    if (/^\/(dugout\/)?articles\//.test(location)) return;
    const path = location.split('?')[0];
    const metadata = pageMetadata(path);
    const title = `${metadata.title} | CricField`;
    const previousTitle = document.title;
    const added: Element[] = [];
    const previous = new Map<Element, string | null>();
    const meta = (attribute: 'name' | 'property', key: string, content: string) => {
      let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
      if (element) previous.set(element, element.getAttribute('content'));
      else {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
        added.push(element);
      }
      element.setAttribute('content', content);
    };
    document.title = title;
    meta('name', 'description', metadata.description);
    meta('property', 'og:title', title);
    meta('property', 'og:description', metadata.description);
    meta('property', 'og:type', 'website');
    meta('property', 'og:site_name', 'CricField');
    meta('name', 'twitter:card', 'summary');
    meta('name', 'twitter:title', title);
    meta('name', 'twitter:description', metadata.description);
    if (/^\/(admin(?:\/|$)|photo-pipeline(?:\/|$))/.test(path)) {
      meta('name', 'robots', 'noindex, nofollow');
    } else {
      meta('name', 'robots', 'index, follow');
    }
    const origin = normalizeSiteOrigin(import.meta.env.VITE_SITE_ORIGIN);
    const canonicalPath = path === '/' || path === '/home' ? '' : path;
    const url = `${origin}${canonicalPath ? canonicalPath : '/'}`;
    let canonical = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
      added.push(canonical);
    }
    canonical.href = url;
    meta('property', 'og:url', url);
    return () => {
      document.title = previousTitle;
      added.forEach(element => element.remove());
      previous.forEach((value, element) => value === null ? element.removeAttribute('content') : element.setAttribute('content', value));
    };
  }, [location]);
  return null;
}
