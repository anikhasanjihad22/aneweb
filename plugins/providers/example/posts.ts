import { Post, ProviderContext } from "../types";
import { ITEMS } from "./data";

const toPost = (i: (typeof ITEMS)[number]): Post => ({ title: i.title, link: i.id, image: i.image, borderRadius: 8 });

// Home rows. Return [] for page 2+ when your source has no more pages.
export const getPosts = async function ({ page = 1 }: {
  filter: string; page: number; providerValue: string; signal: AbortSignal; providerContext: ProviderContext;
}): Promise<Post[]> {
  return page > 1 ? [] : ITEMS.map(toPost);
};

// Search box.
export const getSearchPosts = async function ({ searchQuery, page = 1 }: {
  searchQuery: string; page: number; providerValue: string; signal: AbortSignal; providerContext: ProviderContext;
}): Promise<Post[]> {
  if (page > 1) return [];
  const q = searchQuery.trim().toLowerCase();
  return ITEMS.filter((i) => i.title.toLowerCase().includes(q)).map(toPost);
};
