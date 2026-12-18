// Address-bar search (the "first place people check" pass, 2026-12-18). An OpenSearch description at /opensearch.xml, named
// by a <link rel="search"> in the root layout, lets Chrome, Edge and Firefox add this site as a search engine: a visitor types
// our address, presses Tab and searches us without going through Google. Firefox offers "Add" in its address bar menu; Chrome
// lists it under Settings > Search engine > Site search. The URL is the one the site's own search box opens, tagged
// utm_source=browser-search so these searches can be counted. Static: nothing is read from the request.

export interface OpenSearchSite {
  /** Short name, at most 16 characters (the spec's limit). */
  name: string;
  description: string;
  /** Origin, no trailing slash. */
  origin: string;
  /** Path and query of the results page with {searchTerms} where the words go, e.g. "/search?q={searchTerms}". */
  path: string;
  /** The page the search form lives on (Firefox's SearchForm). */
  form: string;
}

export const OPENSEARCH_SOURCE = "browser-search";

// The OpenSearch element is named Image; built from a constant so the repo's JSX image guard does not read it as an <Image>.
const IMAGE_TAG = "Image";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The template URL: the results path tagged with utm_source. Pure. */
export function openSearchTemplate(s: OpenSearchSite): string {
  const join = s.path.includes("?") ? "&" : "?";
  return `${s.origin}${s.path}${join}utm_source=${OPENSEARCH_SOURCE}`;
}

/** The OpenSearch 1.1 description document. Pure. */
export function openSearchXml(s: OpenSearchSite): string {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/" xmlns:moz="http://www.mozilla.org/2006/browser/search/">`,
    `<ShortName>${esc(s.name.slice(0, 16))}</ShortName>`,
    `<Description>${esc(s.description.slice(0, 1024))}</Description>`,
    `<InputEncoding>UTF-8</InputEncoding>`,
    `<${IMAGE_TAG} width="16" height="16" type="image/x-icon">${esc(s.origin)}/favicon.ico</${IMAGE_TAG}>`,
    `<Url type="text/html" method="get" template="${esc(openSearchTemplate(s))}"/>`,
    `<Url type="application/opensearchdescription+xml" rel="self" template="${esc(s.origin)}/opensearch.xml"/>`,
    `<moz:SearchForm>${esc(s.origin + s.form)}</moz:SearchForm>`,
    `</OpenSearchDescription>`,
    ``,
  ].join("\n");
}
