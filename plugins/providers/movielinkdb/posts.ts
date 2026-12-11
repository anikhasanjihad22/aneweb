// Fork of Zenda-Cross/vega-providers providers/movielinkdb/posts.ts for the
// CineHub website's Rash Plugin. Changes vs upstream:
// - Base URL is hard-coded to the live site https://movielinkbd.at (fallback
//   https://movielinkbd.tv). Upstream resolves it via getBaseUrl() from
//   urls.json, which points at the stale http://movielinkbd.tv, and this
//   plugin tree has no getBaseUrl helper.
// - Keeps upstream's .movie-card/.ml-card parsing, then falls back to a
//   generic parse: any same-origin link that contains a poster image. The
//   site's listing pages are server-rendered, but its card markup changed
//   since upstream's selectors were written, so the old selectors alone
//   return no cards (home rows stay empty, search finds nothing).
// - Search (/search?q=) still returns nothing: the site's search results are
//   rendered client-side, so there are no cards in the HTML cheerio sees.
//   Home and category rows are what this fork fixes; search needs the site's
//   search API, which has to be found from in-browser network traffic.

import { Post, ProviderContext } from "../types";

const BASE_URLS = ["https://movielinkbd.at", "https://movielinkbd.tv"];

const defaultHeaders = {
  Referer: "https://www.google.com",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
};

// --- Normal catalog posts ---
export async function getPosts({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  return fetchPosts({ filter, page, query: "", signal, providerContext });
}

// --- Search posts ---
export async function getSearchPosts({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  return fetchPosts({
    filter: "",
    page,
    query: searchQuery,
    signal,
    providerContext,
  });
}

// --- Core function: try each base URL until one returns cards ---
async function fetchPosts({
  filter,
  query,
  page = 1,
  signal,
  providerContext,
}: {
  filter?: string;
  query?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const started = Date.now();
  let lastError: unknown = null;
  for (const baseUrl of BASE_URLS) {
    try {
      const posts = await fetchFromBase({
        baseUrl,
        filter,
        query,
        page,
        signal,
        providerContext,
      });
      if (posts.length > 0) return posts;
      // Empty result: only try the other base while we still have time
      // budget (the provider worker times out at 45s; the proxy at 24s
      // per fetch), otherwise a second slow fetch would just time out.
      if (Date.now() - started > 15000) return posts;
    } catch (err) {
      lastError = err;
      if (Date.now() - started > 15000) break;
    }
  }
  if (lastError) {
    console.error(
      "Movielinkdb fetchPosts error:",
      lastError instanceof Error ? lastError.message : String(lastError),
    );
  }
  return [];
}

async function fetchFromBase({
  baseUrl,
  filter,
  query,
  page = 1,
  signal,
  providerContext,
}: {
  baseUrl: string;
  filter?: string;
  query?: string;
  page?: number;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  let url: string;

  // --- Build URL for category filter or search query
  if (query && query.trim()) {
    url = `${baseUrl}/search?q=${encodeURIComponent(query)}${
      page > 1 ? `&paged=${page}` : ""
    }`;
  } else if (filter) {
    url = filter.startsWith("/")
      ? `${baseUrl}${filter.replace(/\/$/, "")}${
          page > 1 ? `/page/${page}` : ""
        }`
      : `${baseUrl}/${filter}${page > 1 ? `/page/${page}` : ""}`;
  } else {
    url = `${baseUrl}${page > 1 ? `/page/${page}` : ""}`;
  }

  const { axios, cheerio } = providerContext;
  const res = await axios.get(url, { headers: defaultHeaders, signal });
  const $ = cheerio.load(res.data || "");

  const seen = new Set<string>();
  const catalog: Post[] = [];

  // ★ First page (page 1) → max 20 posts, otherwise up to 100
  const MAX_POSTS = page === 1 ? 20 : 100;

  // --- Parse each movie card block (upstream selectors) ---
  $(".movie-card, .ml-card").each((_, el) => {
    // Stop early once we hit the cap — saves CPU/time on big pages
    if (catalog.length >= MAX_POSTS) return false;

    const card = $(el);

    // Extract the relative or absolute link
    let rawLink =
      card.find("a.title[href]").first().attr("href")?.trim() ||
      card.find("a.ml-poster[href]").first().attr("href")?.trim() ||
      card.find("a.ml-ct[href]").first().attr("href")?.trim() ||
      card
        .find('a[data-mlbd-click-ad="movie-card"][href]')
        .first()
        .attr("href")
        ?.trim() ||
      card.find("a[href]").first().attr("href")?.trim();

    if (!rawLink) return;

    // Convert to full absolute URL
    let fullLink: string;
    try {
      fullLink = new URL(rawLink, baseUrl).href;
    } catch {
      fullLink = rawLink.startsWith("http")
        ? rawLink
        : `${baseUrl}${rawLink.startsWith("/") ? "" : "/"}${rawLink}`;
    }

    if (seen.has(fullLink)) return;

    const title =
      card.find(".title").first().text().trim() ||
      card.find(".ml-ct").first().text().trim() ||
      card.find("a.ml-poster").attr("title")?.trim() ||
      card.find("img").attr("alt")?.trim() ||
      card.find("a[title]").attr("title")?.trim() ||
      "Untitled";

    const image =
      card.find("img").attr("data-src")?.trim() ||
      card.find("img").attr("src")?.trim() ||
      "";

    seen.add(fullLink);
    catalog.push({ title, link: fullLink, image });
  });

  if (catalog.length > 0) return catalog;

  // --- Generic fallback: any same-origin link wrapping a poster image ---
  // Listing pages are server-rendered with poster <img> tags; the link
  // itself is the detail page. Navigation / filter links have no image,
  // and off-site links (app banners, ads) are excluded by origin.
  const origin = new URL(baseUrl).origin;
  const NAV = /^\/(type|language|genre|year|tag|actor|director|search|page)\b/i;
  $("a[href]").each((_, el) => {
    if (catalog.length >= MAX_POSTS) return false;
    const anchor = $(el);
    const rawHref = anchor.attr("href")?.trim() || "";
    if (!rawHref || rawHref === "#" || rawHref.startsWith("javascript:"))
      return;
    let fullLink: string;
    try {
      fullLink = new URL(rawHref, baseUrl).href;
    } catch {
      return;
    }
    let u: URL;
    try {
      u = new URL(fullLink);
    } catch {
      return;
    }
    if (u.origin !== origin) return;
    if (u.pathname === "/" || NAV.test(u.pathname)) return;
    const img = anchor.find("img").first();
    if (!img.length) return;
    const imgSrc =
      img.attr("data-src")?.trim() || img.attr("src")?.trim() || "";
    if (!imgSrc || /no-thumbnail|placeholder/i.test(imgSrc)) return;
    if (seen.has(fullLink)) return;
    const title =
      img.attr("alt")?.trim() ||
      anchor.attr("title")?.trim() ||
      anchor.text().trim() ||
      "Untitled";
    let image: string;
    try {
      image = new URL(imgSrc, baseUrl).href;
    } catch {
      image = imgSrc;
    }
    seen.add(fullLink);
    catalog.push({ title, link: fullLink, image });
  });

  return catalog;
}
