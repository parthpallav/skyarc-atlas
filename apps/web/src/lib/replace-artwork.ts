/** New picture or video for a slot, keeping its dates and settings. */
import type { ApiClient, MapAdEntry } from "@skyarc/api-client";
import type { AdFile } from "./map-ad-file";

type Api = Pick<ApiClient, "createMapAd" | "putMapAdMedia" | "removeMapAd" | "restoreMapAd">;

/**
 * The old entry is only hidden, so it can come back: on a failed upload, or with the returned undo.
 * Hiding it first is what frees the slot for the new one.
 */
export async function replaceArtwork(api: Api, ad: MapAdEntry, { poster, media }: AdFile): Promise<() => Promise<unknown>> {
  const { screenId, slot, brandName, startsOn, endsOn, seconds, fit } = ad;
  await api.removeMapAd(ad.id);
  let newId: string | undefined;
  const revert = async () => {
    if (newId) await api.removeMapAd(newId);
    await api.restoreMapAd(ad.id);
  };
  try {
    newId = (await api.createMapAd({ screenId, slot, brandName, startsOn, endsOn, seconds, fit, poster })).data.id;
    if (media) await api.putMapAdMedia(newId, media);
  } catch (error) {
    await revert();
    throw error;
  }
  return revert;
}
