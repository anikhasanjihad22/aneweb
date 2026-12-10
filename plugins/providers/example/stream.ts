import { Stream, ProviderContext } from "../types";

// `link` is the directLinks[].link from getMeta. Return one entry per server / quality.
export const getStream = async function ({ link }: {
  link: string; type: string; signal: AbortSignal; providerContext: ProviderContext; isDownload?: boolean;
}): Promise<Stream[]> {
  return [{ server: "Rash Demo", link, type: "mp4", quality: "720" }];
};
