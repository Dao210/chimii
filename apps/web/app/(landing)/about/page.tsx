import type { Metadata } from "next";
import { AboutPageClient } from "@/features/landing/components/about-page-client";
import { siteDescriptions } from "@/features/landing/metadata";
import { getRequestLocale } from "@/lib/request-locale";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const title = {
    "zh-Hans": "关于奇觅",
    en: "About Chimii",
    ja: "Chimii について",
    ko: "Chimii 소개",
  }[locale];
  const description = siteDescriptions[locale];
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, url: "/about" },
    alternates: { canonical: "/about" },
  };
}

export default function AboutPage() {
  return <AboutPageClient />;
}
