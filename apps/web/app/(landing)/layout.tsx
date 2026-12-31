import { LocaleProvider } from "@/features/landing/i18n";
import { learningHomeOrigin, siteDescriptions } from "@/features/landing/metadata";
import {
  instrumentSerif,
  notoSerifSC,
} from "@/features/landing/fonts";
import { getRequestLocale } from "@/lib/request-locale";
import { CHIMII_GITHUB_REPOSITORY_URL } from "@chimii/core/constants/release-repository";

const productData = (description: string) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "CHIMII 奇觅",
      url: learningHomeOrigin,
      sameAs: [CHIMII_GITHUB_REPOSITORY_URL],
    },
    {
      "@type": "Product",
      name: "CHIMII 奇觅",
      category: "Hands-on learning",
      description,
    },
  ],
});

export default async function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialLocale = await getRequestLocale();
  const jsonLd = productData(siteDescriptions[initialLocale]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className={`${instrumentSerif.variable} ${notoSerifSC.variable} landing-light h-full overflow-x-hidden overflow-y-auto bg-white`}>
        <LocaleProvider initialLocale={initialLocale}>{children}</LocaleProvider>
      </div>
    </>
  );
}
