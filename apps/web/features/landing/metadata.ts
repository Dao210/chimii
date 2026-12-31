import type { Metadata } from "next";
import { getRequestLocale } from "@/lib/request-locale";
import { inventionCopy } from "./components/invention-copy";
import type { Locale } from "./i18n";

export const learningHomeOrigin = "https://chimii.com";

export const siteDescriptions: Record<Locale, string> = {
  "zh-Hans":
    "孩子听写总写错，生字反复练习还是记不住？奇觅通过汉字拼图、错字复习和纸上练习，帮助孩子轻松记住字形。还可以动手搭积木、探索电路，发现学习的乐趣。",
  en: "Tricky Chinese characters in dictation? Kids learn how to write them with puzzles, spaced review and printable worksheets. They can also build with bricks and explore circuits.",
  ja: "書き取りで何度も間違える漢字を、パズルや定期的な復習、穴埋めプリントで楽しく覚えよう。ブロック工作や回路の実験にも挑戦できます。",
  ko: "받아쓰기에서 자꾸 틀리는 한자, 퍼즐과 주기적인 복습, 종이 학습지로 즐겁게 익혀 보세요. 블록을 조립하고 회로도 실험할 수 있어요.",
};

export async function learningHomeMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const copy = inventionCopy[locale];
  const title =
    "CHIMII 奇觅 — " +
    copy.headline.replaceAll("\n", locale === "ko" ? " " : "");
  const description = siteDescriptions[locale];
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
