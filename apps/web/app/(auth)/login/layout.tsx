import Image from "next/image";
import { LocaleProvider } from "@/features/landing/i18n";
import { inventionCopy } from "@/features/landing/components/invention-copy";
import landingStyles from "@/features/landing/components/invention-landing.module.css";
import {
  InventionFooter,
  InventionHeader,
} from "@/features/landing/components/invention-landing";
import { instrumentSerif, notoSerifSC } from "@/features/landing/fonts";
import { getRequestLocale } from "@/lib/request-locale";
import styles from "./login.module.css";

const loginTitles = {
  "zh-Hans": "家长登录",
  en: "Parent sign-in",
  ja: "保護者ログイン",
  ko: "보호자 로그인",
};

export async function generateMetadata() {
  const locale = await getRequestLocale();
  return { title: loginTitles[locale], alternates: { canonical: null } };
}

export default async function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialLocale = await getRequestLocale();

  return (
    <div
      className={`${instrumentSerif.variable} ${notoSerifSC.variable} landing-light h-full overflow-x-hidden overflow-y-auto bg-white`}
    >
      <LocaleProvider initialLocale={initialLocale}>
        <div
          id="home"
          lang={initialLocale}
          className={`${landingStyles.marketing} flex min-h-full flex-col`}
        >
          <InventionHeader auth />
          <main className={styles.main}>
            <div className={styles.panel}>{children}</div>
            <Image
              className={landingStyles.illustration}
              src="/learning/together.webp"
              alt={inventionCopy[initialLocale].familyAlt}
              width={1536}
              height={1024}
              sizes="(max-width: 740px) 80vw, (max-width: 1380px) 47vw, 640px"
              quality={85}
              loading="eager"
            />
          </main>
          <InventionFooter />
        </div>
      </LocaleProvider>
    </div>
  );
}
