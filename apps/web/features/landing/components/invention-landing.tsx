"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Languages,
  Plus,
} from "lucide-react";
import { useAuthStore } from "@chimii/core/auth";
import { ChimiiInventorBrand } from "@chimii/ui/components/common/chimii-inventor-brand";
import { localeLabels, locales, useLocale } from "../i18n";
import { useDashboardCtaHref } from "../utils/use-dashboard-cta";
import { activities, inventionCopy, type Activity } from "./invention-copy";
import { ActivityIcon, LearningDemo } from "./learning-demo";
import styles from "./invention-landing.module.css";

type HeaderProps =
  | { auth: true }
  | {
      auth?: false;
      ctaHref: string;
      ctaLabel: string;
      select: (activity: Activity) => void;
    };

function Brand() {
  return (
    <Link href="/" className={styles.brand}>
      <ChimiiInventorBrand />
    </Link>
  );
}

export function InventionHeader(props: HeaderProps) {
  const { locale, setLocale } = useLocale();
  const copy = inventionCopy[locale];
  const root = props.auth ? "/" : "";
  return (
    <header className={styles.header}>
      <div className={styles.wrap}>
        <Brand />
        <nav aria-label={copy.navigation}>
          {props.auth ? (
            <Link href="/#how-it-works">{copy.examples}</Link>
          ) : (
            activities.map((key) => (
              <a
                key={key}
                href="#how-it-works"
                onClick={() => props.select(key)}
              >
                {copy.activities[key].title}
              </a>
            ))
          )}
          <a href={root + "#possibilities"}>{copy.learn}</a>
          <a href={root + "#for-parents"}>{copy.parents}</a>
        </nav>
        <label className={styles.language}>
          <Languages size={18} aria-hidden />
          <span>{localeLabels[locale]}</span>
          <ChevronDown size={14} aria-hidden />
          <select
            aria-label={copy.language}
            value={locale}
            onChange={(event) => {
              const next = locales.find((item) => item === event.target.value);
              if (next) setLocale(next);
            }}
          >
            {locales.map((l) => (
              <option key={l} value={l}>
                {localeLabels[l]}
              </option>
            ))}
          </select>
        </label>
        <Link
          href={props.auth ? "/" : props.ctaHref}
          className={styles.primary}
        >
          {props.auth ? copy.back : props.ctaLabel}
          <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
    </header>
  );
}

export function InventionLanding() {
  const { locale } = useLocale();
  const copy = inventionCopy[locale];
  const user = useAuthStore((state) => state.user);
  const ctaHref = useDashboardCtaHref();
  const ctaLabel = user ? copy.dashboard : copy.start;
  const [active, select] = useState<Activity>("hanzi");
  const questions = activities.flatMap((key) => copy.activities[key].guide);

  return (
    <div className={styles.home} lang={locale} id="home">
      <InventionHeader ctaHref={ctaHref} ctaLabel={ctaLabel} select={select} />
      <main>
        <section className={styles.hero}>
          <div className={styles.pitch}>
            <h1>{copy.headline}</h1>
            <p>{copy.intro}</p>
            <div className={styles.actions}>
              <a
                href="#how-it-works"
                className={styles.primary}
                onClick={() => select("hanzi")}
              >
                {copy.tryCharacter}
                <ArrowRight size={18} aria-hidden />
              </a>
              <a href="#possibilities" className={styles.secondary}>
                {copy.seeLearning}
                <ArrowDown size={17} aria-hidden />
              </a>
            </div>
          </div>
          <Image
            src="/learning/open-book.webp"
            alt={copy.heroAlt}
            width={1536}
            height={1024}
            sizes="(max-width: 520px) 90vw, (max-width: 740px) 470px, (max-width: 1380px) 48vw, 660px"
            className={styles.illustration}
            quality={85}
            preload
          />
        </section>
        <LearningDemo active={active} select={select} copy={copy} />
        <section className={styles.learn} id="possibilities">
          <h2>{copy.learningTitle}</h2>
          <div className={styles.columns}>
            {activities.map((key) => {
              const item = copy.activities[key];
              return (
                <article key={key}>
                  <ActivityIcon activity={key} />
                  <h3>{item.skill}</h3>
                  <p>{item.practice}</p>
                  <a href="#how-it-works" onClick={() => select(key)}>
                    {item.tryIt}
                    <ArrowUpRight aria-hidden size={16} />
                  </a>
                </article>
              );
            })}
          </div>
        </section>
        <section className={styles.parents} id="for-parents">
          <Image
            src="/learning/together.webp"
            alt={copy.familyAlt}
            width={1536}
            height={1024}
            sizes="(max-width: 520px) 90vw, (max-width: 740px) 470px, (max-width: 1380px) 41vw, 564px"
            className={styles.illustration}
            quality={85}
          />
          <div className={styles.guide}>
            <p>{copy.parents}</p>
            <h2>{copy.familyTitle}</h2>
          </div>
          <div className={styles.questions}>
            {questions.map(({ question, answer }, index) => (
              <details key={question} open={index === 0}>
                <summary>
                  {question}
                  <Plus aria-hidden size={20} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
            <details>
              <summary>
                {copy.materials}
                <Plus aria-hidden size={20} />
              </summary>
              <p>{copy.preparation}</p>
            </details>
          </div>
        </section>
        <section className={styles.end}>
          <h2>{copy.closing}</h2>
          <div className={styles.actions}>
            {activities.map((key) => (
              <a
                key={key}
                href="#how-it-works"
                className={key === active ? styles.primary : styles.secondary}
                onClick={() => select(key)}
              >
                {copy.activities[key].action}
                <ArrowRight size={16} aria-hidden />
              </a>
            ))}
          </div>
        </section>
      </main>
      <InventionFooter />
    </div>
  );
}

export function InventionFooter() {
  const { locale } = useLocale();
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <Brand />
        <small>© {new Date().getFullYear()} CHIMII 奇觅</small>
        <a href="#home">
          {inventionCopy[locale].top}
          <ArrowUp aria-hidden size={16} />
        </a>
      </div>
    </footer>
  );
}
