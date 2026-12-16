"use client";

import { AdminShell } from "@/components/admin/AdminShell";
import { ApiError, resolveMediaUrl } from "@/lib/api";
import {
  createAdminArticle,
  fetchAdminArticle,
  fetchAdminCategories,
  publishAdminArticle,
  scheduleAdminArticle,
  updateAdminArticle,
  uploadAdminMedia,
} from "@/lib/admin/api";
import { makePublicId, slugFromHeadline, slugify } from "@/lib/admin/slug";
import type {
  AdminCategory,
  AdminContentBlock,
  AdminTranslation,
  ArticleStatus,
  ArticleWritePayload,
} from "@/lib/admin/types";
import { assertImageWithinLimit } from "@/lib/admin/upload";
import { absoluteSiteUrl } from "@/lib/paths";
import {
  effectiveSeoDescription,
  effectiveSeoTitle,
  trimSeo,
} from "@/lib/seo";
import { site } from "@/lib/site";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";

function emptyTranslation(languageCode: "hi" | "en"): AdminTranslation {
  return {
    languageCode,
    slug: "",
    title: "",
    summary: "",
    authorDisplayName: "Miracle Times Desk",
    imageAlt: "",
    imageCaption: "",
    imagePosition: "center",
    seoTitle: "",
    seoDescription: "",
    content: [{ type: "p", text: "" }],
  };
}

function translationHasContent(item: AdminTranslation) {
  return Boolean(
    item.title.trim() ||
      item.slug.trim() ||
      item.summary.trim() ||
      item.content.some((block) => block.text.trim()),
  );
}

function languageLabel(code: "hi" | "en") {
  return code === "hi" ? "Hindi" : "English";
}

function toDatetimeLocalValue(iso?: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Local calendar today (YYYY-MM-DD) — earliest selectable date. */
function minDateValue() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function splitDatetimeLocal(value: string): { date: string; time: string } {
  if (!value) return { date: "", time: "" };
  const [date = "", timePart = ""] = value.split("T");
  return { date, time: timePart.slice(0, 5) };
}

function joinDatetimeLocal(date: string, time: string): string {
  if (!date) return "";
  return `${date}T${time || "00:00"}`;
}

function isOnOrAfterTodayLocal(value: string) {
  if (!value) return true;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getTime() >= today.getTime();
}

function DatetimeFields({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const { date, time } = splitDatetimeLocal(value);
  const minDate = minDateValue();

  return (
    <div>
      <span className="admin-label" id={`${id}-label`}>
        {label}
      </span>
      <div
        className="admin-datetime-fields"
        role="group"
        aria-labelledby={`${id}-label`}
      >
        <div>
          <label className="admin-label-subtle" htmlFor={`${id}-date`}>
            Date
          </label>
          <input
            id={`${id}-date`}
            className="admin-field"
            type="date"
            min={minDate}
            value={date}
            onChange={(event) => {
              const nextDate = event.target.value;
              if (!nextDate) {
                onChange("");
                return;
              }
              onChange(joinDatetimeLocal(nextDate, time || "00:00"));
            }}
          />
        </div>
        <div>
          <label className="admin-label-subtle" htmlFor={`${id}-time`}>
            Time
          </label>
          <input
            id={`${id}-time`}
            className="admin-field"
            type="time"
            value={time}
            disabled={!date}
            onChange={(event) => {
              const nextTime = event.target.value;
              onChange(joinDatetimeLocal(date || minDate, nextTime));
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function ArticleEditor({ articleId }: { articleId?: number }) {
  const router = useRouter();
  const isEdit = typeof articleId === "number";
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  /** Currently edited article language — only this language is required to save/publish. */
  const [articleLanguage, setArticleLanguage] = useState<"hi" | "en">("hi");
  /** Languages that already exist on the saved article (edit mode). */
  const [persistedLanguages, setPersistedLanguages] = useState<Array<"hi" | "en">>(
    [],
  );

  const [publicId, setPublicId] = useState(() => makePublicId("story"));
  const [status, setStatus] = useState<ArticleStatus>("draft");
  const [featured, setFeatured] = useState(false);
  const [breaking, setBreaking] = useState(false);
  const [featuredImageId, setFeaturedImageId] = useState<number | null>(null);
  const [gallery, setGallery] = useState<Array<{ id: number; url: string }>>(
    [],
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragSlot, setDragSlot] = useState<"featured" | "gallery" | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const featuredDragDepthRef = useRef(0);
  const galleryDragDepthRef = useRef(0);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const imageSectionRef = useRef<HTMLDivElement>(null);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [tagsText, setTagsText] = useState("");
  const [publishedAtLocal, setPublishedAtLocal] = useState("");
  const [scheduledAtLocal, setScheduledAtLocal] = useState("");
  /** Loaded values — unchanged historical datetimes are preserved on save. */
  const [originalPublishedAtLocal, setOriginalPublishedAtLocal] = useState("");
  const [originalScheduledAtLocal, setOriginalScheduledAtLocal] = useState("");
  const [hi, setHi] = useState<AdminTranslation>(() => emptyTranslation("hi"));
  const [en, setEn] = useState<AdminTranslation>(() => emptyTranslation("en"));
  /** Once true for a language, title edits no longer overwrite the slug. */
  const [slugLocked, setSlugLocked] = useState({ hi: false, en: false });
  const [seoOpen, setSeoOpen] = useState(false);

  function showError(messageText: string) {
    setMessage(null);
    setError(messageText);
    // Defer scroll until the alert is painted near the action buttons.
    requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function showMessage(messageText: string) {
    setError(null);
    setMessage(messageText);
    requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  useEffect(() => {
    let cancelled = false;
    fetchAdminCategories()
      .then((cats) => {
        if (cancelled) return;
        setCategories(cats);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Unable to load categories.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isEdit || !articleId) return;
    let cancelled = false;
    setLoading(true);
    fetchAdminArticle(articleId)
      .then((article) => {
        if (cancelled) return;
        setPublicId(article.publicId);
        setStatus(article.status);
        setFeatured(article.featured);
        setBreaking(article.breaking);
        setFeaturedImageId(article.featuredImageId ?? null);
        setGallery(
          (article.gallery || [])
            .filter((item) => item.id && item.fileUrl)
            .map((item) => ({
              id: item.id,
              url: resolveMediaUrl(item.fileUrl),
            })),
        );
        setCategoryIds(article.categories.map((item) => item.id));
        setTagsText((article.tags || []).join(", "));
        const publishedLocal = toDatetimeLocalValue(article.publishedAt);
        const scheduledLocal = toDatetimeLocalValue(article.scheduledAt);
        setPublishedAtLocal(publishedLocal);
        setScheduledAtLocal(scheduledLocal);
        setOriginalPublishedAtLocal(publishedLocal);
        setOriginalScheduledAtLocal(scheduledLocal);
        const hiTranslation =
          article.translations.find((item) => item.languageCode === "hi") ||
          emptyTranslation("hi");
        const enTranslation =
          article.translations.find((item) => item.languageCode === "en") ||
          emptyTranslation("en");
        const nextHi: AdminTranslation = {
          ...hiTranslation,
          seoTitle: hiTranslation.seoTitle || "",
          seoDescription: hiTranslation.seoDescription || "",
          content: hiTranslation.content.length
            ? hiTranslation.content
            : [{ type: "p", text: "" }],
        };
        const nextEn: AdminTranslation = {
          ...enTranslation,
          seoTitle: enTranslation.seoTitle || "",
          seoDescription: enTranslation.seoDescription || "",
          content: enTranslation.content.length
            ? enTranslation.content
            : [{ type: "p", text: "" }],
        };
        setHi(nextHi);
        setEn(nextEn);
        const existing = article.translations
          .map((item) => item.languageCode)
          .filter((code): code is "hi" | "en" => code === "hi" || code === "en");
        setPersistedLanguages(existing);
        setArticleLanguage(existing.includes("hi") ? "hi" : existing[0] || "hi");
        // Preserve existing slugs while editing; do not auto-resync from titles.
        setSlugLocked({
          hi: Boolean(nextHi.slug),
          en: Boolean(nextEn.slug),
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : "Unable to load article.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [articleId, isEdit]);

  const active = articleLanguage === "hi" ? hi : en;
  const setActive = articleLanguage === "hi" ? setHi : setEn;
  const isBilingual = persistedLanguages.length > 1;

  const previewHref = useMemo(() => {
    if (!isEdit || !articleId) return null;
    const slug = (articleLanguage === "hi" ? hi.slug : en.slug).trim();
    if (!slug) return null;
    return `/admin/articles/preview/?id=${articleId}&lang=${articleLanguage}`;
  }, [isEdit, articleId, articleLanguage, hi.slug, en.slug]);

  function selectArticleLanguage(next: "hi" | "en") {
    if (next === articleLanguage) return;

    const current = articleLanguage === "hi" ? hi : en;
    const target = next === "hi" ? hi : en;
    const switchingAwayFromContent = translationHasContent(current);
    const targetAlreadyPersisted = persistedLanguages.includes(next);
    const targetHasContent = translationHasContent(target);

    // Switching between existing bilingual versions keeps both; no discard.
    if (isBilingual && targetAlreadyPersisted) {
      setArticleLanguage(next);
      return;
    }

    if (switchingAwayFromContent && !targetHasContent) {
      const confirmed = window.confirm(
        `Switch article language to ${languageLabel(next)}? ` +
          `${languageLabel(articleLanguage)} content stays in the form if you switch back, ` +
          `but only ${languageLabel(next)} will be saved/published.`,
      );
      if (!confirmed) return;
    }

    setArticleLanguage(next);
  }

  const serpTitle = effectiveSeoTitle(active.seoTitle, active.title);
  const serpDescription = effectiveSeoDescription(
    active.seoDescription,
    active.summary,
  );
  const serpUrl = absoluteSiteUrl(
    site.url,
    active.slug.trim() ? `/news/${active.slug.trim()}` : "/news/",
  );

  function updateTranslation(
    patch: Partial<AdminTranslation>,
    options?: { syncSlug?: boolean },
  ) {
    setActive((current) => {
      const next = { ...current, ...patch };
      const locked = slugLocked[current.languageCode];
      if (options?.syncSlug && patch.title !== undefined && !locked) {
        // publicId already unique — use it as a stable fallback for non-Latin titles.
        next.slug = slugFromHeadline(patch.title, {
          fallbackSeed: publicId,
        });
      }
      return next;
    });
  }

  function updateBlock(index: number, patch: Partial<AdminContentBlock>) {
    setActive((current) => ({
      ...current,
      content: current.content.map((block, i) =>
        i === index ? { ...block, ...patch } : block,
      ),
    }));
  }

  function addBlock(type: "p" | "h2") {
    setActive((current) => ({
      ...current,
      content: [...current.content, { type, text: "" }],
    }));
  }

  function removeBlock(index: number) {
    setActive((current) => ({
      ...current,
      content:
        current.content.length <= 1
          ? current.content
          : current.content.filter((_, i) => i !== index),
    }));
  }

  function moveBlock(index: number, direction: -1 | 1) {
    setActive((current) => {
      const next = [...current.content];
      const target = index + direction;
      if (target < 0 || target >= next.length) return current;
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return { ...current, content: next };
    });
  }

  function buildPayload(nextStatus: ArticleStatus): ArticleWritePayload {
    const tags = tagsText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const normalizeTranslation = (item: AdminTranslation): AdminTranslation => {
      const title = item.title.trim();
      const summary = item.summary.trim();
      let slug = item.slug.trim();
      if (!slug && title) {
        slug = slugFromHeadline(title, {
          fallbackSeed: publicId,
          ensureUnique: true,
        });
      }
      const seoTitle = trimSeo(item.seoTitle);
      const seoDescription = trimSeo(item.seoDescription);

      return {
        languageCode: item.languageCode,
        slug,
        title,
        summary,
        authorDisplayName: item.authorDisplayName?.trim() || null,
        imageAlt: item.imageAlt || "",
        imageCaption: item.imageCaption || null,
        imagePosition: item.imagePosition || "center",
        // Persist null when empty so the public site can fall back at render time.
        seoTitle: seoTitle || null,
        seoDescription: seoDescription || null,
        content: item.content
          .map((block) => ({ type: block.type, text: block.text.trim() }))
          .filter((block) => block.text.length > 0),
      };
    };

    const selected =
      articleLanguage === "hi"
        ? normalizeTranslation(hi)
        : normalizeTranslation(en);

    const publishedAtChanged = publishedAtLocal !== originalPublishedAtLocal;
    const scheduledAtChanged = scheduledAtLocal !== originalScheduledAtLocal;

    return {
      publicId: publicId.trim(),
      status: nextStatus,
      featured,
      breaking,
      featuredImageId:
        featuredImageId && gallery.some((item) => item.id === featuredImageId)
          ? featuredImageId
          : null,
      galleryImageIds: gallery.map((item) => item.id),
      // Omit unchanged datetimes on edit so historical values are not re-validated.
      publishedAt: !isEdit
        ? fromDatetimeLocalValue(publishedAtLocal)
        : publishedAtChanged
          ? fromDatetimeLocalValue(publishedAtLocal)
          : undefined,
      scheduledAt: !isEdit
        ? fromDatetimeLocalValue(scheduledAtLocal)
        : scheduledAtChanged
          ? fromDatetimeLocalValue(scheduledAtLocal)
          : undefined,
      categoryIds,
      tags,
      // Single-language publish: only the selected language is required.
      // Omitted sibling translations are preserved by the backend upsert.
      translations: [selected],
    };
  }

  function validatePayload(payload: ArticleWritePayload) {
    if (
      payload.galleryImageIds?.length &&
      !payload.featuredImageId
    ) {
      return "Add a featured image. It is the main image for this article.";
    }
    if (!payload.publicId) return "Public ID is required.";
    if (!payload.categoryIds?.length) return "Select at least one category.";
    if (!payload.translations.length) {
      return "Select an article language and complete its content.";
    }
    for (const translation of payload.translations) {
      if (!translation.title || !translation.slug || !translation.summary) {
        return `Complete title, slug, and summary for ${languageLabel(translation.languageCode)}.`;
      }
      if (!translation.content.length) {
        return `Add at least one content block for ${languageLabel(translation.languageCode)}.`;
      }
    }
    if (payload.status === "scheduled" && !payload.scheduledAt && !scheduledAtLocal) {
      return "Scheduled articles need a schedule date.";
    }
    if (publishedAtLocal && publishedAtLocal !== originalPublishedAtLocal) {
      if (!isOnOrAfterTodayLocal(publishedAtLocal)) {
        return "Published at must be today or a future date.";
      }
    }
    if (scheduledAtLocal && scheduledAtLocal !== originalScheduledAtLocal) {
      if (!isOnOrAfterTodayLocal(scheduledAtLocal)) {
        return "Scheduled at must be today or a future date.";
      }
    }
    if (
      payload.status === "scheduled" &&
      scheduledAtLocal &&
      !isOnOrAfterTodayLocal(scheduledAtLocal)
    ) {
      return "Scheduled at must be today or a future date.";
    }
    return null;
  }

  async function save(nextStatus: ArticleStatus) {
    const payload = buildPayload(nextStatus);
    const validationError = validatePayload(payload);
    if (validationError) {
      showError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      if (isEdit && articleId) {
        const updated = await updateAdminArticle(articleId, payload);
        setStatus(updated.status);
        setOriginalPublishedAtLocal(publishedAtLocal);
        setOriginalScheduledAtLocal(scheduledAtLocal);
        setPersistedLanguages(
          updated.translations
            .map((item) => item.languageCode)
            .filter((code): code is "hi" | "en" => code === "hi" || code === "en"),
        );
        showMessage(
          nextStatus === "draft"
            ? "Draft saved."
            : `Article saved as ${updated.status}.`,
        );
      } else {
        const created = await createAdminArticle(payload);
        showMessage("Article created.");
        router.replace(`/admin/articles/edit/?id=${created.id}`);
      }
    } catch (err) {
      showError(
        err instanceof ApiError ? err.message : "Unable to save article.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function publishNow() {
    if (publishedAtLocal && !isOnOrAfterTodayLocal(publishedAtLocal)) {
      showError("Published at must be today or a future date.");
      return;
    }
    if (!isEdit || !articleId) {
      await save("published");
      return;
    }

    const payload = buildPayload("draft");
    const validationError = validatePayload(payload);
    if (validationError) {
      showError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      // Save content first, then flip status via /publish so published_at is set.
      await updateAdminArticle(articleId, payload);
      const publishedAt =
        publishedAtLocal && isOnOrAfterTodayLocal(publishedAtLocal)
          ? fromDatetimeLocalValue(publishedAtLocal) || undefined
          : undefined;
      await publishAdminArticle(articleId, publishedAt);
      setStatus("published");
      setOriginalPublishedAtLocal(publishedAtLocal);
      showMessage("Article published.");
    } catch (err) {
      showError(err instanceof ApiError ? err.message : "Publish failed.");
    } finally {
      setSaving(false);
    }
  }

  async function scheduleNow() {
    const scheduledAt = fromDatetimeLocalValue(scheduledAtLocal);
    if (!scheduledAt) {
      showError("Choose a schedule date before scheduling.");
      return;
    }
    if (!isOnOrAfterTodayLocal(scheduledAtLocal)) {
      showError("Scheduled at must be today or a future date.");
      return;
    }
    if (!isEdit || !articleId) {
      await save("scheduled");
      return;
    }

    const payload = buildPayload("draft");
    const validationError = validatePayload(payload);
    if (validationError) {
      showError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await updateAdminArticle(articleId, payload);
      await scheduleAdminArticle(articleId, scheduledAt);
      setStatus("scheduled");
      setOriginalScheduledAtLocal(scheduledAtLocal);
      showMessage("Article scheduled.");
    } catch (err) {
      showError(err instanceof ApiError ? err.message : "Schedule failed.");
    } finally {
      setSaving(false);
    }
  }

  async function uploadInto(
    target: "featured" | "gallery",
    fileList: FileList | File[] | null,
  ) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length || uploadingImage) return;

    const extraCount = gallery.filter((item) => item.id !== featuredImageId)
      .length;
    const room = target === "featured" ? 1 : 4 - extraCount;

    if (room <= 0) {
      setImageError(
        "The extra images are full. An article can have 4 images besides the featured image.",
      );
      setMessage(null);
      return;
    }

    const batch = (target === "featured" ? incoming.slice(0, 1) : incoming).slice(
      0,
      room,
    );
    const overflow = incoming.length - batch.length;
    setImageError(null);
    setMessage(null);
    setUploadingImage(true);
    const added: Array<{ id: number; url: string }> = [];
    const problems: string[] = [];

    try {
      for (const file of batch) {
        try {
          assertImageWithinLimit(file);
          const uploaded = await uploadAdminMedia(file);
          added.push({ id: uploaded.id, url: uploaded.fileUrl });
        } catch (err) {
          const messageText =
            err instanceof ApiError || err instanceof Error
              ? err.message
              : "Upload failed.";
          problems.push(`${file.name}: ${messageText}`);
        }
      }

      if (added.length && target === "featured") {
        const nextFeatured = added[0];
        setGallery((current) => {
          const withoutOld = featuredImageId
            ? current.filter((item) => item.id !== featuredImageId)
            : current;
          if (withoutOld.some((item) => item.id === nextFeatured.id)) {
            return withoutOld;
          }
          return [nextFeatured, ...withoutOld].slice(0, 5);
        });
        setFeaturedImageId(nextFeatured.id);
        setMessage("Featured image updated.");
      } else if (added.length) {
        setGallery((current) => {
          const next = [...current];
          for (const item of added) {
            if (next.length >= 5) break;
            if (!next.some((entry) => entry.id === item.id)) next.push(item);
          }
          return next;
        });
        setMessage(
          added.length === 1
            ? "Extra image uploaded."
            : `${added.length} extra images uploaded.`,
        );
      }

      if (target === "featured" && incoming.length > 1) {
        problems.push("Only the first file was used for the featured image.");
      }
      if (overflow && target === "gallery") {
        problems.push(
          "Only 4 extra images can be added, 5 images in total with the featured image.",
        );
      }
      if (problems.length) {
        setImageError(problems.join(" "));
        requestAnimationFrame(() => {
          imageSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        });
      }
    } finally {
      setUploadingImage(false);
    }
  }

  function selectFeaturedImage(item: { id: number; url: string }) {
    setFeaturedImageId(item.id);
    setImageError(null);
    setMessage("Featured image updated.");
  }

  function removeGalleryImage(id: number) {
    setGallery((current) => current.filter((item) => item.id !== id));
    if (featuredImageId === id) {
      setFeaturedImageId(null);
    }
    setImageError(null);
    setMessage(
      featuredImageId === id
        ? "Featured image removed."
        : "Extra image removed.",
    );
  }

  function onDragEnter(slot: "featured" | "gallery") {
    return (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const depth =
        slot === "featured" ? featuredDragDepthRef : galleryDragDepthRef;
      depth.current += 1;
      if (event.dataTransfer.types.includes("Files")) {
        setDragSlot(slot);
      }
    };
  }

  function onDragLeave(slot: "featured" | "gallery") {
    return (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const depth =
        slot === "featured" ? featuredDragDepthRef : galleryDragDepthRef;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) {
        setDragSlot((current) => (current === slot ? null : current));
      }
    };
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
  }

  function onDrop(slot: "featured" | "gallery") {
    return (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const depth =
        slot === "featured" ? featuredDragDepthRef : galleryDragDepthRef;
      depth.current = 0;
      setDragSlot((current) => (current === slot ? null : current));
      void uploadInto(slot, event.dataTransfer.files);
    };
  }

  function toggleCategory(id: number) {
    setCategoryIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  return (
    <AdminShell
      title={isEdit ? "Edit article" : "New article"}
      subtitle="Publish in Hindi or English — both languages are never required"
      actions={
        <>
          {previewHref ? (
            <a
              className="admin-btn"
              href={previewHref}
              target="_blank"
              rel="noreferrer"
            >
              Preview
            </a>
          ) : null}
          <Link className="admin-btn" href="/admin/articles/">
            Back to list
          </Link>
        </>
      }
    >
      {error ? <div className="admin-alert error">{error}</div> : null}
      {message ? <div className="admin-alert success">{message}</div> : null}
      {loading ? (
        <div className="admin-alert info">Loading article…</div>
      ) : (
        <form
          className="admin-stack"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void save(status === "published" ? "published" : "draft");
          }}
        >
          <div className="admin-card admin-card-pad admin-form-grid two">
            <div>
              <label className="admin-label" htmlFor="public-id">
                Public ID
              </label>
              <input
                id="public-id"
                className="admin-field"
                value={publicId}
                onChange={(event) => setPublicId(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="admin-label" htmlFor="status">
                Status
              </label>
              <select
                id="status"
                className="admin-select"
                value={status}
                onChange={(event) => setStatus(event.target.value as ArticleStatus)}
              >
                <option value="draft">draft</option>
                <option value="scheduled">scheduled</option>
                <option value="published">published</option>
                <option value="archived">archived</option>
              </select>
            </div>
            <DatetimeFields
              id="published-at"
              label="Published at"
              value={publishedAtLocal}
              onChange={setPublishedAtLocal}
            />
            <DatetimeFields
              id="scheduled-at"
              label="Scheduled at"
              value={scheduledAtLocal}
              onChange={setScheduledAtLocal}
            />
            <div className="admin-check-row">
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(event) => setFeatured(event.target.checked)}
                />
                Featured
              </label>
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={breaking}
                  onChange={(event) => setBreaking(event.target.checked)}
                />
                Breaking
              </label>
            </div>
            <div>
              <label className="admin-label" htmlFor="tags">
                Tags (comma separated)
              </label>
              <input
                id="tags"
                className="admin-field"
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
              />
            </div>
          </div>

          <div className="admin-card admin-card-pad">
            <strong>Categories</strong>
            <div className="admin-check-row" style={{ marginTop: 12 }}>
              {categories.map((category) => {
                const label =
                  category.translations.find((item) => item.languageCode === "en")
                    ?.name ||
                  category.translations[0]?.name ||
                  category.slug;
                return (
                  <label key={category.id} className="admin-check">
                    <input
                      type="checkbox"
                      checked={categoryIds.includes(category.id)}
                      onChange={() => toggleCategory(category.id)}
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </div>

          <div ref={imageSectionRef}>
            {imageError ? (
              <div className="admin-alert error" role="alert">
                {imageError}
              </div>
            ) : null}
            <div className="admin-card admin-card-pad">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <strong>Featured image</strong>
                <button
                  type="button"
                  className="admin-btn"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingImage ? "Uploading…" : "Upload image"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  hidden
                  onChange={(event) => {
                    void uploadInto("featured", event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>
              <p className="admin-muted" style={{ marginTop: 8, marginBottom: 0 }}>
                This is the main image on the article and on the homepage. Max
                size 1 MB.
              </p>
              {gallery.find((item) => item.id === featuredImageId) ? (
                <div className="admin-media-grid" style={{ marginTop: 14 }}>
                  {gallery
                    .filter((item) => item.id === featuredImageId)
                    .map((item) => (
                      <div key={item.id} className="admin-media-item is-selected">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt="" />
                        <button
                          type="button"
                          className="admin-image-remove"
                          aria-label="Remove featured image"
                          title="Remove featured image"
                          onClick={() => removeGalleryImage(item.id)}
                        >
                          ×
                        </button>
                        <div className="admin-media-meta">
                          <strong>Main image</strong>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div
                  className={`admin-dropzone ${
                    dragSlot === "featured" ? "is-active" : ""
                  }`}
                  onDragEnter={onDragEnter("featured")}
                  onDragLeave={onDragLeave("featured")}
                  onDragOver={onDragOver}
                  onDrop={onDrop("featured")}
                  role="button"
                  tabIndex={0}
                  aria-label="Drop the featured image here or use Upload image"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  <div className="admin-dropzone-copy">
                    <strong>
                      {dragSlot === "featured"
                        ? "Drop the main image"
                        : "Drag & drop the main image"}
                    </strong>
                    <span>or use the Upload image button</span>
                    <span>1 image · 1 MB or smaller · JPEG, PNG, WebP, or AVIF</span>
                  </div>
                </div>
              )}
            </div>

            <div className="admin-card admin-card-pad">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <strong>More images</strong>
                <button
                  type="button"
                  className="admin-btn"
                  disabled={
                    uploadingImage ||
                    gallery.filter((item) => item.id !== featuredImageId).length >=
                      4
                  }
                  onClick={() => galleryInputRef.current?.click()}
                >
                  {uploadingImage ? "Uploading…" : "Upload images"}
                </button>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  hidden
                  onChange={(event) => {
                    void uploadInto("gallery", event.target.files);
                    event.target.value = "";
                  }}
                />
              </div>
              <p className="admin-muted" style={{ marginTop: 8, marginBottom: 0 }}>
                Up to 4 more images, 5 in total with the featured image. These
                show as thumbnails. On the article, a click moves that image
                into the main spot. Each image must be 1 MB or smaller.
              </p>
              {gallery.filter((item) => item.id !== featuredImageId).length <
              4 ? (
                <div
                  className={`admin-dropzone ${
                    dragSlot === "gallery" ? "is-active" : ""
                  }`}
                  onDragEnter={onDragEnter("gallery")}
                  onDragLeave={onDragLeave("gallery")}
                  onDragOver={onDragOver}
                  onDrop={onDrop("gallery")}
                  role="button"
                  tabIndex={0}
                  aria-label="Drop extra images here or use Upload images"
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      galleryInputRef.current?.click();
                    }
                  }}
                >
                  <div className="admin-dropzone-copy">
                    <strong>
                      {dragSlot === "gallery"
                        ? "Drop extra images"
                        : "Drag & drop extra images"}
                    </strong>
                    <span>or use the Upload images button</span>
                    <span>
                      {gallery.filter((item) => item.id !== featuredImageId).length}
                      /4 extra images
                    </span>
                  </div>
                </div>
              ) : (
                <p className="admin-muted" style={{ marginTop: 12 }}>
                  4 extra images added. Remove one to add another.
                </p>
              )}
              {gallery.some((item) => item.id !== featuredImageId) ? (
                <div className="admin-media-grid" style={{ marginTop: 14 }}>
                  {gallery
                    .filter((item) => item.id !== featuredImageId)
                    .map((item) => (
                      <div key={item.id} className="admin-media-item">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt="" />
                        <button
                          type="button"
                          className="admin-image-remove"
                          aria-label="Remove extra image"
                          title="Remove image"
                          onClick={() => removeGalleryImage(item.id)}
                        >
                          ×
                        </button>
                        <div className="admin-media-meta">
                          <button
                            type="button"
                            className="admin-btn"
                            onClick={() => selectFeaturedImage(item)}
                          >
                            Set as featured
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="admin-card admin-card-pad">
            <label className="admin-label" htmlFor="article-language">
              Article language
            </label>
            <div className="admin-check-row" style={{ marginTop: 10 }}>
              <label className="admin-check">
                <input
                  type="radio"
                  name="article-language"
                  checked={articleLanguage === "hi"}
                  onChange={() => selectArticleLanguage("hi")}
                />
                Hindi
              </label>
              <label className="admin-check">
                <input
                  type="radio"
                  name="article-language"
                  checked={articleLanguage === "en"}
                  onChange={() => selectArticleLanguage("en")}
                />
                English
              </label>
            </div>
            <p className="admin-muted" style={{ marginTop: 8 }}>
              {isBilingual
                ? "This article already has Hindi and English versions. Switch language to edit either one without removing the other."
                : `Only ${languageLabel(articleLanguage)} content is required to save or publish.`}
            </p>
          </div>

          <div className="admin-card admin-card-pad admin-form-grid two">
            <div>
              <label className="admin-label">
                Title ({languageLabel(articleLanguage)})
              </label>
              <input
                className="admin-field"
                value={active.title}
                onChange={(event) =>
                  updateTranslation(
                    { title: event.target.value },
                    { syncSlug: true },
                  )
                }
                required
              />
            </div>
            <div>
              <label className="admin-label">
                Slug ({languageLabel(articleLanguage)})
              </label>
              <input
                className="admin-field"
                value={active.slug}
                onChange={(event) => {
                  setSlugLocked((current) => ({
                    ...current,
                    [articleLanguage]: true,
                  }));
                  updateTranslation({ slug: slugify(event.target.value) });
                }}
                required
              />
              <p className="admin-muted" style={{ marginTop: 6 }}>
                Auto-generated from the headline; edit anytime. Hindi headlines
                may need a romanized slug.
              </p>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label className="admin-label">Summary</label>
              <textarea
                className="admin-textarea"
                value={active.summary}
                onChange={(event) =>
                  updateTranslation({ summary: event.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="admin-label">Author display name</label>
              <input
                className="admin-field"
                value={active.authorDisplayName || ""}
                onChange={(event) =>
                  updateTranslation({ authorDisplayName: event.target.value })
                }
              />
            </div>
            <div>
              <label className="admin-label">Image position</label>
              <input
                className="admin-field"
                value={active.imagePosition ?? ""}
                placeholder="center"
                onChange={(event) =>
                  updateTranslation({ imagePosition: event.target.value })
                }
              />
              <p className="admin-muted" style={{ marginTop: 6 }}>
                CSS focus inside the crop, e.g. center, left, right, top, or 50%
                20%. Empty saves as center.
              </p>
            </div>
            <div>
              <label className="admin-label">Image alt</label>
              <input
                className="admin-field"
                value={active.imageAlt || ""}
                onChange={(event) =>
                  updateTranslation({ imageAlt: event.target.value })
                }
              />
            </div>
            <div>
              <label className="admin-label">Image caption</label>
              <input
                className="admin-field"
                value={active.imageCaption || ""}
                onChange={(event) =>
                  updateTranslation({ imageCaption: event.target.value })
                }
              />
            </div>
          </div>

          <div className="admin-card admin-card-pad admin-seo-section">
            <div className="admin-seo-head">
              <div>
                <strong>
                  Search engine settings (Optional)
                  {` · ${languageLabel(articleLanguage)}`}
                </strong>
                <p className="admin-muted" style={{ margin: "6px 0 0" }}>
                  Empty fields use this language&apos;s headline and summary.
                </p>
              </div>
              <button
                type="button"
                className="admin-btn"
                aria-expanded={seoOpen}
                onClick={() => setSeoOpen((open) => !open)}
              >
                {seoOpen ? "Hide SEO settings" : "Customize SEO settings"}
              </button>
            </div>

            <div
              className="admin-serp-preview"
              aria-label="Search result preview"
            >
              <div className="admin-serp-card admin-serp-card-compact">
                <div className="admin-serp-url">{serpUrl}</div>
                <div className="admin-serp-title">
                  {serpTitle || "Article title"}
                </div>
                <div className="admin-serp-desc">
                  {serpDescription ||
                    "Add a summary or SEO description to preview the snippet."}
                </div>
              </div>
            </div>

            {seoOpen ? (
              <div className="admin-form-grid two" style={{ marginTop: 14 }}>
                <div>
                  <label
                    className="admin-label"
                    htmlFor={`seo-title-${articleLanguage}`}
                  >
                    SEO title
                  </label>
                  <input
                    id={`seo-title-${articleLanguage}`}
                    className="admin-field"
                    value={active.seoTitle || ""}
                    placeholder={
                      active.title || "Uses article headline when empty"
                    }
                    onChange={(event) =>
                      updateTranslation({ seoTitle: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label
                    className="admin-label"
                    htmlFor={`seo-description-${articleLanguage}`}
                  >
                    SEO description
                  </label>
                  <textarea
                    id={`seo-description-${articleLanguage}`}
                    className="admin-textarea"
                    rows={3}
                    value={active.seoDescription || ""}
                    placeholder={
                      active.summary || "Uses article summary when empty"
                    }
                    onChange={(event) =>
                      updateTranslation({ seoDescription: event.target.value })
                    }
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="admin-card admin-card-pad">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 12,
              }}
            >
              <strong>
                Content blocks ({languageLabel(articleLanguage)})
              </strong>
              <div className="admin-actions">
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => addBlock("p")}
                >
                  Add paragraph
                </button>
                <button
                  type="button"
                  className="admin-btn"
                  onClick={() => addBlock("h2")}
                >
                  Add heading
                </button>
              </div>
            </div>
            <div className="admin-block-list">
              {active.content.map((block, index) => (
                <div className="admin-block" key={`${articleLanguage}-${index}`}>
                  <div className="admin-block-head">
                    <select
                      className="admin-select"
                      style={{ maxWidth: 160 }}
                      value={block.type}
                      onChange={(event) =>
                        updateBlock(index, {
                          type: event.target.value as "p" | "h2",
                        })
                      }
                    >
                      <option value="p">Paragraph</option>
                      <option value="h2">Heading</option>
                    </select>
                    <div className="admin-actions">
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => moveBlock(index, -1)}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="admin-btn"
                        onClick={() => moveBlock(index, 1)}
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-danger"
                        onClick={() => removeBlock(index)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="admin-textarea"
                    value={block.text}
                    onChange={(event) =>
                      updateBlock(index, { text: event.target.value })
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div ref={feedbackRef}>
            {error ? <div className="admin-alert error">{error}</div> : null}
            {message ? (
              <div className="admin-alert success">{message}</div>
            ) : null}
          </div>

          <div className="admin-actions">
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              disabled={saving}
              onClick={() => void save("draft")}
            >
              Save draft
            </button>
            <button
              type="button"
              className="admin-btn"
              disabled={saving}
              onClick={() => void publishNow()}
            >
              Publish now
            </button>
            <button
              type="button"
              className="admin-btn"
              disabled={saving}
              onClick={() => void scheduleNow()}
            >
              Schedule
            </button>
            <button
              type="button"
              className="admin-btn"
              disabled={saving}
              onClick={() => void save(status)}
            >
              Save with current status
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
