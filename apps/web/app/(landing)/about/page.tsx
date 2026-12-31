import type { Metadata } from "next";
import { AboutPageClient } from "@/features/landing/components/about-page-client";

export const metadata: Metadata = {
  title: "About",
  description: "Explore Chinese characters, building and circuits with Chimii, an AI learning and creation platform for children.",
  openGraph: {
    title: "About Chimii",
    description: "Explore Chinese characters, building and circuits with Chimii, an AI learning and creation platform for children.",
    url: "/about",
  },
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  return <AboutPageClient />;
}
