"use client";

import { useEffect, useCallback, useId, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { WheelGesturesPlugin } from "embla-carousel-wheel-gestures";
import type { CarouselItem, CarouselInstagramItem, CarouselTextItem, CarouselImageItem, CarouselFormItem } from "@/types";
import Image from "next/image";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  items: CarouselItem[];
  autoAdvance?: boolean;
  autoAdvanceInterval?: number; // seconds
}

export default function HomeCarousel({ items, autoAdvance = true, autoAdvanceInterval = 6 }: Props) {
  const plugins = [
    WheelGesturesPlugin(),
    ...(autoAdvance ? [Autoplay({ delay: autoAdvanceInterval * 1000, stopOnInteraction: true })] : []),
  ];

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: items.length >= 3 }, plugins);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setCanPrev(emblaApi.canScrollPrev());
    setCanNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  // An arrow tap restarts the auto-advance timer, so the slide a guest just
  // chose doesn't flip away a second later.
  const go = useCallback((dir: "prev" | "next") => {
    if (!emblaApi) return;
    if (dir === "prev") emblaApi.scrollPrev();
    else emblaApi.scrollNext();
    emblaApi.plugins().autoplay?.reset();
  }, [emblaApi]);

  if (!items.length) return null;

  const introduction = items.find((item): item is CarouselTextItem => item.type === "text");
  const signupStyle = {
    fontFamily: introduction?.fontFamily ?? "var(--font-body)",
    color: introduction?.textColor ?? "#A8C4A0",
    letterSpacing: introduction?.letterSpacing,
  };

  return (
    <div className="relative w-full max-w-3xl mx-auto">
      {/* Carousel */}
      <div className="embla home-carousel-viewport" ref={emblaRef}>
        <div className="embla__container">
          {items.map((item) => (
            <div key={item.id} className="embla__slide px-10 md:px-4">
              <SlideContent item={item} onExpand={setExpandedImage} />
            </div>
          ))}
        </div>
      </div>

      {/* Arrows */}
      {items.length > 1 && (
        <>
          <CarouselArrow side="left" disabled={!canPrev} onClick={() => go("prev")} />
          <CarouselArrow side="right" disabled={!canNext} onClick={() => go("next")} />
        </>
      )}

      {/* Expanded image overlay */}
      {expandedImage && (
        <div
          className="iframe-modal-overlay"
          onClick={() => setExpandedImage(null)}
        >
          <div className="relative max-w-2xl w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setExpandedImage(null)}
              className="absolute -top-10 right-0 text-white/80 hover:text-white"
            >
              <X size={24} />
            </button>
            <Image
              src={expandedImage}
              alt="Expanded view"
              width={800}
              height={600}
              className="w-full rounded-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Side arrow ───────────────────────────────────────────────────────────────
function CarouselArrow({
  side,
  disabled,
  onClick,
}: {
  side: "left" | "right";
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Previous" : "Next"}
      className={`carousel-arrow absolute top-1/2 -translate-y-1/2 z-10 ${
        side === "left" ? "left-0 md:-left-14" : "right-0 md:-right-14"
      }`}
    >
      <Icon size={22} strokeWidth={1.25} />
    </button>
  );
}

// ─── Link button shared by image + instagram slides ───────────────────────────
function SlideLink({ label, url, newTab }: { label: string; url: string; newTab?: boolean }) {
  if (!label || !url) return null;
  return (
    <div className="flex justify-center mt-4">
      <a
        href={url}
        target={newTab ? "_blank" : undefined}
        rel={newTab ? "noopener noreferrer" : undefined}
        className="inline-block px-6 py-2.5 bg-[#C97D5A] text-white text-xs tracking-widest uppercase hover:bg-[#b86d4a] transition-colors rounded-sm"
      >
        {label}
      </a>
    </div>
  );
}

function SlideContent({
  item,
  onExpand,
}: {
  item: CarouselItem;
  onExpand: (url: string) => void;
}) {
  if (item.type === "text") {
    const t = item as CarouselTextItem;
    const align = t.alignment ?? "center";
    return (
      <div className="py-10 px-6" style={{ textAlign: align }}>
        <p
          style={{
            fontFamily: t.fontFamily ?? "var(--font-display)",
            fontSize:   t.fontSize ? `${t.fontSize}px` : undefined,
            color:      t.textColor ?? undefined,
            letterSpacing: t.letterSpacing ?? undefined,
          }}
          className={`leading-relaxed ${!t.fontSize ? "text-2xl md:text-4xl" : ""}`}
        >
          {t.text}
        </p>
      </div>
    );
  }

  if (item.type === "image") {
    const img = item as CarouselImageItem;
    return (
      <div className="flex flex-col items-center py-6">
        <div
          className={`relative ${img.expandedImageUrl ? "cursor-pointer" : ""}`}
          onClick={() => img.expandedImageUrl && onExpand(img.expandedImageUrl)}
        >
          <Image
            src={img.imageUrl}
            alt={img.altText ?? "Promotion"}
            width={500}
            height={350}
            className="object-contain max-h-[calc(100dvh-280px)] md:max-h-96 w-auto rounded-sm"
          />
          {img.expandedImageUrl && (
            <p className="text-center text-xs mt-2 opacity-60 tracking-widest uppercase">
              Tap to expand
            </p>
          )}
        </div>
        <SlideLink label={img.linkLabel ?? ""} url={img.linkUrl ?? ""} newTab={img.linkNewTab} />
      </div>
    );
  }

  if (item.type === "form") {
    return <CarouselForm item={item as CarouselFormItem} />;
  }

  if (item.type === "instagram") {
    return <InstagramSlide item={item as CarouselInstagramItem} />;
  }

  return null;
}

// ─── Inline Instagram SVG glyph ───────────────────────────────────────────────
function InstagramIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function InstagramSlide({ item }: { item: CarouselInstagramItem }) {
  const caption = item.captionOverride || item.cachedCaption || "";
  const truncated = caption.length > 200 ? caption.slice(0, 197) + "…" : caption;

  const imageUrl = item.cachedImageUrl?.replace(/&amp;/g, "&");
  const [failedImage, setFailedImage] = useState("");

  if (!imageUrl || imageUrl === failedImage) {
    return (
      <div className="flex flex-col items-center">
        <a
          href={item.instagramUrl || "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center gap-3 py-8 px-6 text-center"
          style={{ color: item.textColor ?? "#A8C4A0" }}
          onClick={!item.instagramUrl ? (e) => e.preventDefault() : undefined}
        >
          <InstagramIcon size={32} />
          {truncated && <p className="text-sm">{truncated}</p>}
          {item.instagramUrl && <span className="text-xs underline">View the post on Instagram</span>}
        </a>
        <SlideLink label={item.linkLabel ?? ""} url={item.linkUrl ?? ""} newTab={item.linkNewTab} />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <a
        href={item.instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block relative group w-full"
        aria-label="View on Instagram"
      >
        <div className="relative flex justify-center py-2">
          <Image
            src={imageUrl}
            onError={() => setFailedImage(imageUrl)}
            alt="Instagram post"
            width={480}
            height={480}
            unoptimized
            className="object-contain max-h-80 w-auto rounded-sm"
          />
          <div className="absolute top-4 right-4 text-white/80 group-hover:text-white transition-colors">
            <InstagramIcon size={18} />
          </div>
        </div>
        {truncated && (
          <p className="mx-auto max-w-md px-4 text-center text-sm leading-relaxed" style={{ color: item.textColor ?? "#A8C4A0" }}>
            {truncated}
          </p>
        )}
      </a>
      <SlideLink label={item.linkLabel ?? ""} url={item.linkUrl ?? ""} newTab={item.linkNewTab} />
    </div>
  );
}

function CarouselForm({ item }: { item: CarouselFormItem }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const formInstance = useId();
  const mailingList = item.purpose === "mailing-list";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(false);
    try {
      const payload = mailingList
        ? { email: values.email, source: "homepage", website: new FormData(e.currentTarget).get("website") }
        : { formId: item.formId, formName: item.title, data: values };
      const res = await fetch(mailingList ? "/api/popup/subscribe" : "/api/forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Submission failed");
      setSubmitted(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="py-10 text-center">
        <p className="text-lg tracking-wider">Thank you!</p>
        <p className={mailingList ? "text-sm mt-2" : "text-sm mt-2 opacity-60"}>
          {mailingList ? "You’re on the Common Good mailing list." : "We received your submission."}
        </p>
      </div>
    );
  }

  return (
    <div className="py-6 px-4 max-w-md mx-auto overflow-y-auto max-h-[calc(100dvh-220px)] md:max-h-none">
      {item.headerImageUrl ? (
        <div className="mb-4 flex justify-center">
          <Image
            src={item.headerImageUrl}
            alt=""
            width={480}
            height={240}
            className="w-full max-h-48 object-cover rounded-sm"
          />
        </div>
      ) : (
        <>
          {item.title && (
            <h3
              className="mb-2 leading-tight"
              style={{
                fontFamily:  item.titleFontFamily ?? (mailingList ? "inherit" : "var(--font-display)"),
                fontSize:    item.titleFontSize ? `${item.titleFontSize}px` : "1.25rem",
                color:       item.titleColor ?? undefined,
                textAlign:   item.titleAlignment ?? "center",
              }}
            >
              {item.title}
            </h3>
          )}
          {item.description && (
            <p
              className={mailingList ? "mb-4 leading-relaxed" : "mb-4 leading-relaxed opacity-70"}
              style={{
                fontSize:  item.descriptionFontSize ? `${item.descriptionFontSize}px` : "0.875rem",
                color:     item.descriptionColor ?? undefined,
                textAlign: item.titleAlignment ?? "center",
              }}
            >
              {item.description}
            </p>
          )}
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {mailingList && <input type="text" name="website" hidden tabIndex={-1} autoComplete="off" />}
        {item.fields.map((field) => (
          <div key={field.id}>
            <label htmlFor={`${formInstance}-${field.id}`} className={`block text-xs mb-1 uppercase ${mailingList ? "" : "tracking-wider opacity-70"}`}>
              {field.label}{field.required && " *"}
            </label>
            {field.type === "textarea" ? (
              <textarea
                id={`${formInstance}-${field.id}`}
                required={field.required}
                rows={3}
                value={values[field.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                className="w-full bg-transparent border-b border-current/30 focus:border-current/70 outline-none py-1 text-sm resize-none transition-colors"
              />
            ) : (
              <input
                id={`${formInstance}-${field.id}`}
                autoComplete={field.type === "email" ? "email" : undefined}
                type={field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
                required={field.required}
                value={values[field.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                className="w-full bg-transparent border-b border-current/30 focus:border-current/70 outline-none py-1 text-sm transition-colors"
              />
            )}
          </div>
        ))}
        {error && (
          <p className="text-sm text-center opacity-80" style={{ color: item.titleColor ?? undefined }}>
            Something went wrong — please try again, or email us directly.
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className={`mt-4 w-full py-2.5 text-sm uppercase transition-colors disabled:opacity-50 ${mailingList
            ? "border border-current bg-transparent text-inherit hover:bg-white/10"
            : "bg-[#C97D5A] text-white tracking-widest hover:bg-[#b86d4a]"}`}
        >
          {loading ? "Sending..." : item.submitLabel || "Submit"}
        </button>
      </form>
    </div>
  );
}
