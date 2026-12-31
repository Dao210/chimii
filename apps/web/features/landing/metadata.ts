import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/request-locale";
import { inventionCopy } from "./components/invention-copy";

export const learningHomeOrigin = "https://chimii.com";

export async function learningHomeMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = inventionCopy[locale];
  const title =
    "CHIMII 奇觅 — " +
    copy.headline.replaceAll("\n", locale === "ko" ? " " : "");
  const description = copy.intro.replaceAll("\n", "");
  return {
    metadataBase: new URL(learningHomeOrigin),
    title: { absolute: title },
    description,
    openGraph: {
      title,
      description,
      url: "/",
      images: [
        {
          url: "/learning/open-book.webp",
          width: 1536,
          height: 1024,
          alt: copy.heroAlt,
        },
      ],
    },
    alternates: { canonical: "/" },
  };
}
