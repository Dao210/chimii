import brandMarkAsset from "../../assets/chimii-brand.png";
import logoAsset from "../../assets/chimii-logo.svg";

// Next.js returns StaticImageData; Vite returns the URL string directly.
function assetUrl(asset: string | { src: string }): string {
  return typeof asset === "string" ? asset : asset.src;
}

export const CHIMII_BRAND_MARK_SRC = assetUrl(brandMarkAsset);
export const CHIMII_LOGO_SRC = assetUrl(logoAsset);
