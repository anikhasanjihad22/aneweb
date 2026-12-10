import { Info, ProviderContext } from "../types";
import { ITEMS } from "./data";

// Details page. `linkList` is what the Play / Episodes list is built from.
export const getMeta = async function ({ link }: { link: string; providerContext: ProviderContext }): Promise<Info> {
  const item = ITEMS.find((i) => i.id === link) ?? ITEMS[0];
  return {
    title: item.title,
    synopsis: item.description,
    image: item.image,
    imdbId: "",
    type: "movie",
    tags: ["Open movie", "Animation"],
    linkList: [{ title: item.title, quality: "720", directLinks: [{ title: "Play", link: item.video, type: "movie" }] }],
  };
};
