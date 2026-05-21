/** Canonical public site URL for Open Graph and wallet metadata. */
export const FIULINK_SITE_URL = "https://www.fiulink.com";

export function fiulinkAssetUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${FIULINK_SITE_URL}${normalized}`;
}
