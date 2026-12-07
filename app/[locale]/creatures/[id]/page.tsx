import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getAllCreatures, getCreatureById, getCreatureImage } from "@/lib/folklore-data";
import { isValidLocale, getDictionary, getCtLabel, LOCALES, type Locale } from "@/lib/i18n";
import { getCountryName, getRegionName, getTypeName } from "@/lib/i18n-names";
import { getRegionColors } from "@/lib/region-colors";
import Breadcrumb from "@/components/Breadcrumb";
import LanguageSelector from "@/components/LanguageSelector";
import { getCreatureTranslation } from "@/lib/creature-translations";
import { getCreatureArticle } from "@/lib/articles";
import { getEditorialCreature } from "@/lib/editorial-creatures";
import { getTaleLinks } from "@/lib/tale-links";
import { localizeTags, localizeDescription } from "@/lib/tag-i18n";
import BulgasariSampleCard, { isBulgasari } from "@/components/BulgasariSampleCard";
import GuidePromoCard, { KOREAN_GUIDE_CREATURE_IDS } from "@/components/GuidePromoCard";

import { GrowthView } from "@/components/GrowthAnalytics";
import GrowthReadingLinks from "@/components/GrowthReadingLinks";
import ArtlinkPromo from "@/components/ArtlinkPromo";
import { isGrowthPage, GROWTH_CAMPAIGN_ID } from "@/lib/growth-campaign";
import { getEditorialImage } from "@/lib/editorial-images";
import EditorialFigure from "@/components/EditorialFigure";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://folklore-bestiary.vercel.app";

// ─── SSG: pre-render important creatures only (rest via ISR) ───

export function generateStaticParams() {
  const creatures = getAllCreatures().filter((c) => c.ip);
  return LOCALES.flatMap((locale) =>
    creatures.map((c) => ({ locale, id: c.id }))
  );
}

// ─── Dynamic metadata ───

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id: rawId } = await params;
  const id = decodeURIComponent(rawId); // 한글 슬러그는 인코딩된 채로 도착
  if (!isValidLocale(locale)) return { title: "Not Found" };
  const creature = getCreatureById(id);
  if (!creature) return { title: "Creature Not Found" };

  const editorial = getEditorialCreature(id, locale);
  const illustration = getEditorialImage(id, locale);
  const image = illustration?.src || getCreatureImage(creature.id);
  const ogImage = illustration?.shareSrc || image || "/og-default.png";
  const countryLocalized = getCountryName(creature.country, locale as Locale);
  const typeLocalized = getTypeName(creature.t, locale as Locale);
  const trans = getCreatureTranslation(creature.id, locale as Locale);
  const descText = localizeDescription(
    trans?.d || creature.d,
    locale as Locale,
    countryLocalized,
    typeLocalized
  );
  const title = editorial?.title || `${creature.n} — ${countryLocalized}`;
  const description = editorial?.metaDescription || (descText.length > 160 ? descText.slice(0, 157) + "..." : descText);

  const langAlternates: Record<string, string> = {};
  for (const l of LOCALES) {
    langAlternates[l] = `${SITE_URL}/${l}/creatures/${creature.id}`;
  }

  return {
    title,
    description,
    openGraph: {
      type: "article",
      title,
      description,
      url: `${SITE_URL}/${locale}/creatures/${creature.id}`,
      images: [{ url: ogImage, width: 1200, height: illustration ? 800 : 630, alt: illustration?.alt || creature.n }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
    alternates: {
      canonical: `${SITE_URL}/${locale}/creatures/${creature.id}`,
      languages: langAlternates,
    },
  };
}

// ─── Page Component ───

export default async function CreaturePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: rawLocale, id: rawId } = await params;
  const id = decodeURIComponent(rawId); // 한글 슬러그는 인코딩된 채로 도착
  if (!isValidLocale(rawLocale)) notFound();
  const locale: Locale = rawLocale;

  const creature = getCreatureById(id);
  if (!creature) notFound();
  const editorial = getEditorialCreature(id, locale);

  const pagePath = `/${locale}/creatures/${creature.id}`;
  const growth = isGrowthPage(pagePath);
  const t = getDictionary(locale);
  const illustration = getEditorialImage(id, locale);
  const image = illustration?.src || getCreatureImage(creature.id);
  const colors = getRegionColors(creature.region);
  const trans = getCreatureTranslation(creature.id, locale);

  const countryName = getCountryName(creature.country, locale);
  const regionName = getRegionName(creature.region, locale);
  const typeName = editorial?.displayType || getTypeName(creature.t, locale);

  const description = editorial?.description || localizeDescription(
    trans?.d || creature.d,
    locale,
    countryName,
    typeName
  );
  const abilities = editorial?.abilities ?? localizeTags(
    Array.isArray(trans?.ab) ? trans.ab : creature.ab,
    locale
  );
  const weaknesses = editorial?.weaknesses ?? localizeTags(
    Array.isArray(trans?.wk) ? trans.wk : creature.wk,
    locale
  );
  const genres = localizeTags(creature.gf, locale);
  const rawSh = trans?.sh || creature.sh;
  const storyHooks = editorial?.storyHooks ?? (rawSh
    ? (Array.isArray(rawSh) ? rawSh : [rawSh]).map((s) =>
        localizeDescription(s, locale, countryName, typeName)
      )
    : null);

  // 심화 아티클 (있을 때만 — content/articles/{id}.json)
  const article = editorial
    ? {
        sourceTitle: editorial.title,
        sourceLang: locale,
        factBased: true,
        sections: editorial.sections,
        sources: editorial.sources,
        researchNote: editorial.researchNote,
      }
    : getCreatureArticle(creature.id, locale);
  const articleSections = article
    ? ([
        ["article.origin", article.sections.origin],
        ["article.legend", article.sections.legend],
        ["article.variants", article.sections.variants],
        ["article.culture", article.sections.culture],
      ] as const).filter(([, text]) => text && text.length > 0)
    : [];
  const articleBody = articleSections.map(([, text]) => text).join("\n\n");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: editorial?.title || creature.n,
    description,
    image: image ? `${SITE_URL}${image}` : `${SITE_URL}/og-default.png`,
    author: { "@type": "Organization", name: "Global Folklore Bestiary" },
    publisher: { "@type": "Organization", name: "Global Folklore Bestiary" },
    mainEntityOfPage: `${SITE_URL}/${locale}/creatures/${creature.id}`,
    inLanguage: locale,
    ...(editorial ? {
      dateModified: editorial.reviewedAt,
      citation: editorial.sources.map(source => ({
        "@type": "CreativeWork",
        name: source.title,
        url: source.url,
      })),
    } : {}),
    ...(articleBody
      ? { articleBody, wordCount: articleBody.split(/\s+/).length }
      : {}),
    keywords: [
      editorial?.displayType || creature.t,
      creature.country,
      creature.region,
      creature.ln,
      ...(editorial ? [] : creature.ab || []),
    ].join(", "),
  };

  const breadcrumbItems = [
    { label: t["nav.home"], href: "/" },
    { label: t["index.breadcrumb"], href: `/${locale}/creatures` },
    {
      label: regionName,
      href: `/${locale}/creatures/region/${creature.region.toLowerCase().replace(/\s+/g, "-")}`,
    },
    {
      label: countryName,
      href: `/${locale}/creatures/country/${creature.countryCode.toLowerCase()}`,
    },
    { label: creature.ln || creature.n },
  ];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbItems.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.label,
      ...(item.href ? { item: `${SITE_URL}${item.href}` } : {}),
    })),
  };

  // 내부 링크: 같은 나라 / 같은 유형 (SEO + 탐색 동선)
  const allCreatures = getAllCreatures();
  const relatedCountry = allCreatures
    .filter((c) => c.countryCode === creature.countryCode && c.id !== creature.id)
    .slice(0, 6);
  const relatedType = allCreatures
    .filter((c) => c.t === creature.t && c.countryCode !== creature.countryCode)
    .slice(0, 6);
  // 같은 설화 등장 존재 (content/tale-links.json)
  const relatedTale = getTaleLinks(creature.id)
    .map((l) => getCreatureById(l.id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const editorialRelated = (editorial?.relatedIds || [])
    .map(id => getCreatureById(id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <main
        lang={locale}
        style={{
          minHeight: "100vh",
          background: `linear-gradient(135deg, ${colors.bg} 0%, #0a0a0a 100%)`,
          color: "#eed8c0",
          fontFamily: "'Segoe UI', system-ui, sans-serif",
        }}
      >
        <Breadcrumb items={breadcrumbItems} locale={locale} accentColor={colors.accent} />

        <LanguageSelector locale={locale} basePath={`/creatures/${creature.id}`} />

        <article style={{ maxWidth: "800px", margin: "0 auto", padding: "40px 24px" }}>
          {/* Creature Image */}
          {image && !growth && !illustration && (
            <div
              style={{
                width: "100%",
                maxWidth: "600px",
                margin: "0 auto 32px",
                borderRadius: "16px",
                overflow: "hidden",
                border: `2px solid ${colors.accent}44`,
                boxShadow: `0 0 40px ${colors.accent}22`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt={creature.n}
                width={600}
                height={600}
                style={{ width: "100%", height: "auto", display: "block" }}
              />
              {(isBulgasari(creature.id) || editorial) && (
                <p style={{ padding: "10px 14px", fontSize: 12, color: "#b7aa99" }}>
                  {{ ko: "창작적 재해석 이미지. 전승마다 모습이 다릅니다.", en: "An artistic interpretation. Appearance varies across traditions.", ja: "創作的なイメージ。姿は伝承によって異なります。", zh: "艺术化演绎；不同传说中的形态并不相同。" }[locale]}
                </p>
              )}
            </div>
          )}

          {/* Header */}
          <header style={{ marginBottom: "32px" }}>
            <h1
              style={{
                fontSize: "clamp(28px, 5vw, 42px)",
                fontWeight: 800,
                color: colors.accent,
                marginBottom: "8px",
                lineHeight: 1.2,
              }}
            >
              {editorial?.title || creature.n}
            </h1>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "12px",
                fontSize: "14px",
              }}
            >
              <span
                style={{
                  background: `${colors.accent}22`,
                  color: colors.accent,
                  padding: "4px 12px",
                  borderRadius: "20px",
                  border: `1px solid ${colors.accent}44`,
                }}
              >
                {typeName}
              </span>
              <span
                style={{
                  background: "#ffffff11",
                  padding: "4px 12px",
                  borderRadius: "20px",
                }}
              >
                {editorial?.tradition || `${countryName} · ${regionName}`}
              </span>
              {!editorial && creature.ct && (
                <span
                  style={{
                    background: "#ffffff11",
                    padding: "4px 12px",
                    borderRadius: "20px",
                  }}
                >
                  {getCtLabel(locale, creature.ct)}
                </span>
              )}
              {!editorial && <span
                style={{
                  background: creature.f >= 7 ? "#ff000022" : "#ffaa0022",
                  padding: "4px 12px",
                  borderRadius: "20px",
                  color: creature.f >= 7 ? "#ff4444" : "#ffaa44",
                }}
              >
                {t["creature.fear"]} {creature.f}/10
              </span>}
            </div>
          </header>

          {/* Description */}
          <section style={{ marginBottom: "32px" }}>
            <h2 style={{ fontSize: "18px", color: colors.accent, marginBottom: "12px" }}>
              {t["creature.description"]}
            </h2>
            <p style={{ lineHeight: 1.8, fontSize: "16px", color: "#ccc" }}>{description}</p>
          </section>

          {illustration && <EditorialFigure image={illustration} />}

          {growth && <>
            <GrowthView page={pagePath} campaign={GROWTH_CAMPAIGN_ID} />
            <GrowthReadingLinks page={pagePath} locale={locale} links={[
              ...editorialRelated.slice(0, 2).map(c => ({ href: `/${locale}/creatures/${c.id}`, label: c.n })),
              { href: `/${locale}/creatures/country/${creature.countryCode.toLowerCase()}`, label: locale === "ko" ? `${countryName} 도감 더 읽기` : `Explore the ${countryName} index` },
            ]} />
          </>}
          {/* Creature Image */}
          {image && growth && !illustration && (
            <div
              style={{
                width: "100%",
                maxWidth: "600px",
                margin: "0 auto 32px",
                borderRadius: "16px",
                overflow: "hidden",
                border: `2px solid ${colors.accent}44`,
                boxShadow: `0 0 40px ${colors.accent}22`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt={creature.n}
                width={600}
                height={600}
                style={{ width: "100%", height: "auto", display: "block" }}
              />
              {(isBulgasari(creature.id) || editorial) && (
                <p style={{ padding: "10px 14px", fontSize: 12, color: "#b7aa99" }}>
                  {{ ko: "창작적 재해석 이미지. 전승마다 모습이 다릅니다.", en: "An artistic interpretation. Appearance varies across traditions.", ja: "創作的なイメージ。姿は伝承によって異なります。", zh: "艺术化演绎；不同传说中的形态并不相同。" }[locale]}
                </p>
              )}
            </div>
          )}

          {/* In-depth article sections */}
          {KOREAN_GUIDE_CREATURE_IDS.includes(creature.id) && <div style={{ marginBottom: 24 }}><GuidePromoCard locale={locale} /></div>}
          {isBulgasari(creature.id) && <BulgasariSampleCard locale={locale} creatureId={creature.id} />}
          {articleSections.map(([key, text]) => (
            <section key={key} style={{ marginBottom: "32px" }}>
              <h2 style={{ fontSize: "18px", color: colors.accent, marginBottom: "12px" }}>
                {editorial && locale === "ko" && key === "article.culture" ? "오늘의 창작과 활용" : t[key]}
              </h2>
              {text.split(/\n{2,}|\n/).filter(Boolean).map((para, i) => (
                <p
                  key={i}
                  style={{ lineHeight: 1.8, fontSize: "16px", color: "#ccc", marginBottom: "12px" }}
                >
                  {para}
                </p>
              ))}
            </section>
          ))}
          {editorial && (
            <h2 style={{ fontSize: "18px", color: colors.accent, marginBottom: "12px" }}>
              {locale === "ko" ? "자료와 확인 범위" : "Research notes"}
            </h2>
          )}
          {article && (
            <p style={{ fontSize: editorial ? "14px" : "12px", lineHeight: 1.7, color: "#aaa", marginBottom: "32px" }}>
              {article.sources?.length ? (
                <>
                  {article.sources.map((source, index) => (
                    <span key={source.url}>
                      {index > 0 && " · "}
                      <a href={source.url} target="_blank" rel="noopener noreferrer" style={{ color: "#bbb" }}>{source.title}</a>
                    </span>
                  ))}
                  {article.researchNote && <span style={{ display: "block", marginTop: 8, color: "#aaa" }}>{article.researchNote}</span>}
                  {editorial && <span style={{ display: "block", marginTop: 8, color: "#aaa" }}>{locale === "ko" ? "확인일" : "Reviewed"} {editorial.reviewedAt}</span>}
                </>
              ) : article.factBased ? (
                t["article.attributionFact"].replace("{title}", article.sourceTitle)
              ) : (
                <>
                  {t["article.attribution"].replace("{title}", article.sourceTitle)}{" · "}
                  <a
                    href={`https://${article.sourceLang}.wikipedia.org/wiki/${encodeURIComponent(article.sourceTitle)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#999" }}
                  >
                    Wikipedia
                  </a>
                </>
              )}
            </p>
          )}

          {/* Abilities & Weaknesses */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: editorial ? "repeat(auto-fit, minmax(min(100%, 260px), 1fr))" : "1fr 1fr",
              gap: "24px",
              marginBottom: "32px",
            }}
          >
            {abilities && abilities.length > 0 && (
              <section>
                <h2
                  style={{ fontSize: "16px", color: colors.accent, marginBottom: "12px" }}
                >
                  {editorial ? (locale === "ko" ? "자료에서 확인한 특징" : "Traits in the sources") : t["creature.abilities"]}
                </h2>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {abilities.map((a) => (
                    <li
                      key={a}
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #ffffff11",
                        fontSize: "14px",
                      }}
                    >
                      {a}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {weaknesses && weaknesses.length > 0 && (
              <section>
                <h2
                  style={{ fontSize: "16px", color: "#ff6666", marginBottom: "12px" }}
                >
                  {editorial ? (locale === "ko" ? "해당 이야기의 조건" : "Limits in these accounts") : t["creature.weaknesses"]}
                </h2>
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {weaknesses.map((w) => (
                    <li
                      key={w}
                      style={{
                        padding: "6px 0",
                        borderBottom: "1px solid #ffffff11",
                        fontSize: "14px",
                      }}
                    >
                      {w}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Sources */}
          {!editorial && creature.src && (
            <section style={{ marginBottom: "32px" }}>
              <h2
                style={{ fontSize: "16px", color: colors.accent, marginBottom: "12px" }}
              >
                {t["creature.sources"]}
              </h2>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {(Array.isArray(creature.src) ? creature.src : [creature.src]).map((s) => (
                  <li key={s} style={{ padding: "4px 0", fontSize: "14px", color: "#999" }}>
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Genres */}
          {!editorial && genres && genres.length > 0 && (
            <section style={{ marginBottom: "32px" }}>
              <h2
                style={{ fontSize: "16px", color: colors.accent, marginBottom: "12px" }}
              >
                {t["creature.genres"]}
              </h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {genres.map((g) => (
                  <span
                    key={g}
                    style={{
                      background: "#ffffff11",
                      padding: "4px 12px",
                      borderRadius: "12px",
                      fontSize: "13px",
                    }}
                  >
                    {g}
                  </span>
                ))}
              </div>
            </section>
          )}

          {locale === "ko" && id === "kr-bulgasari" && (
            <section style={{ marginBottom: "32px" }}>
              <h2 style={{ fontSize: "16px", color: colors.accent }}>불가사리로 첫 장면 쓰기</h2>
              <p>마을을 구하려면 불가사리에게 유일한 다리를 내줘야 한다면?</p>
              <Link href="/ko/studio?starter=bulgasari">이 설화로 장면 써보기 →</Link>
            </section>
          )}

          {/* Story Hooks */}
          {storyHooks && storyHooks.length > 0 && (
            <section style={{ marginBottom: "32px" }}>
              <h2
                style={{ fontSize: "16px", color: colors.accent, marginBottom: "12px" }}
              >
                {editorial ? (locale === "ko" ? "창작을 위한 질문" : "Creative prompts") : t["creature.storyHooks"]}
              </h2>
              {editorial && (
                <p style={{ color: "#aaa", fontSize: "14px", lineHeight: 1.7 }}>
                  {locale === "ko" ? "아래는 전승 사실과 구분한 창작 제안입니다. 이야기의 인물·선택·대가를 새로 정할 때 출발점으로 쓸 수 있습니다." : "Original ideas for fiction or tabletop play. These are creative adaptations, separate from the traditions described above."}
                </p>
              )}
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {storyHooks.map((s) => (
                  <li
                    key={s}
                    style={{
                      padding: "6px 0",
                      borderBottom: "1px solid #ffffff11",
                      fontSize: "14px",
                    }}
                  >
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {editorial?.questions?.length ? (
            <section style={{ marginBottom: 32 }} aria-labelledby="reader-questions">
              <h2 id="reader-questions" style={{ fontSize: 18, color: colors.accent, marginBottom: 16 }}>
                {locale === "ko" ? "자주 묻는 질문" : "Questions from readers"}
              </h2>
              {editorial.questions.map(({ question, answer }) => (
                <div key={question} style={{ marginBottom: 20 }}>
                  <h3 style={{ fontSize: 16, color: "#eed8c0", lineHeight: 1.6, marginBottom: 6 }}>{question}</h3>
                  <p style={{ fontSize: 15, color: "#ccc", lineHeight: 1.8 }}>{answer}</p>
                </div>
              ))}
            </section>
          ) : null}
          {editorial && locale === "ko" && (
            <aside style={{ marginBottom: 32, padding: 24, background: "#ffffff08", border: `1px solid ${colors.accent}44`, borderRadius: 12 }}>
              <h2 style={{ fontSize: 18, color: colors.accent, marginBottom: 10 }}>읽은 설화를 내 이야기로</h2>
              <p style={{ fontSize: 15, color: "#ccc", lineHeight: 1.8, marginBottom: 16 }}>
                마음에 든 질문과 출처를 작업실에 직접 옮겨, 주인공의 선택과 다섯 시퀀스를 작성하세요.
                무료 작업실은 이 브라우저에 글을 저장하고 파일로 내보낼 수 있습니다.
              </p>
              <Link href="/ko/studio" prefetch={false} style={{ display: "inline-block", padding: "12px 18px", background: colors.accent, color: "#111", borderRadius: 8, fontWeight: 700, textDecoration: "none" }}>
                무료 설화 작업실 열기
              </Link>
            </aside>
          )}

          <ArtlinkPromo key={pagePath} locale={locale} placement="creature" />

          {/* Related creatures (internal links) */}
          {[
            { title: locale === "ko" ? "함께 비교해 읽기" : "Continue exploring", items: editorialRelated },
            { title: locale === "ko" && editorial ? "전승과 소재가 연결되는 존재" : t["creature.relatedTale"], items: relatedTale },
            { title: `${t["creature.relatedCountry"]} · ${countryName}`, items: relatedCountry },
            { title: `${t["creature.relatedType"]} · ${typeName}`, items: editorial ? [] : relatedType },
          ].map(
            ({ title, items }) =>
              items.length > 0 && (
                <section key={title} style={{ marginBottom: "32px" }}>
                  <h2 style={{ fontSize: "16px", color: colors.accent, marginBottom: "12px" }}>
                    {title}
                  </h2>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    {items.map((c) => (
                      <Link
                        key={c.id}
                        href={`/${locale}/creatures/${c.id}`}
                        style={{
                          display: "block",
                          background: "#ffffff0a",
                          border: "1px solid #ffffff18",
                          borderRadius: "10px",
                          padding: "10px 14px",
                          textDecoration: "none",
                          color: "#eed8c0",
                          fontSize: "14px",
                        }}
                      >
                        <div style={{ fontWeight: 600, marginBottom: "2px" }}>{c.n}</div>
                        <div style={{ fontSize: "12px", color: "#999" }}>
                          {getCountryName(c.country, locale)} · {getEditorialCreature(c.id, locale)?.displayType || getTypeName(c.t, locale)}
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )
          )}

          {/* CTA */}
          <div
            style={{
              textAlign: "center",
              padding: "40px 0",
              borderTop: `1px solid ${colors.accent}22`,
            }}
          >
            <Link
              href={`/?creature=${creature.id}`}
              style={{
                display: "inline-block",
                background: colors.accent,
                color: "#000",
                padding: "12px 32px",
                borderRadius: "8px",
                fontWeight: 700,
                textDecoration: "none",
                fontSize: "16px",
              }}
            >
              {t["nav.exploreMap"]}
            </Link>
          </div>
        </article>
      </main>
    </>
  );
}
