"use client";

import { MastheadSearch } from "@/components/MastheadSearch";
import { ThoughtOfTheDay } from "@/components/ThoughtOfTheDay";
import { useI18n } from "@/components/LanguageProvider";
import { demoPath } from "@/lib/paths";
import { siteDisplayName } from "@/lib/site";
import Image from "next/image";
import Link from "next/link";

export function BrandMasthead() {
  const { locale, t } = useI18n();
  const brandName = siteDisplayName(locale);

  return (
    <div className="masthead">
      <div className="wrap masthead-inner">
        <Link href={demoPath("/")} className="brand-lockup">
          <span className="brand-mark">
            <Image
              className="brand-logo"
              src="/mark.png"
              alt=""
              width={428}
              height={214}
              priority
            />
          </span>
          <span className={`brand-name${locale === "hi" ? " is-hi" : ""}`}>
            {brandName}
          </span>
          <span className="brand-tag">{t("brand.tagline")}</span>
        </Link>
        <div className="mast-aside">
          <MastheadSearch />
          <ThoughtOfTheDay />
        </div>
      </div>
    </div>
  );
}
