"use client";

import { useEffect, useCallback, useId, useRef, useState } from "react";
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
  cardColor?: string; // each slide sits on a see-through card of this colour
}

export default function HomeCarousel({ items, autoAdvance = true, autoAdvanceInterval = 6, cardColor = "#1A1F17" }: Props) {
  const plugins = [
    WheelGesturesPlugin(),
    // Like a streaming app's home row: moves on by itself, and a swipe or tap
    // only restarts the countdown instead of switching auto-advance off.
    ...(autoAdvance ? [Autoplay({ delay: autoAdvanceInterval * 1000, stopOnInteraction: false })] : []),
  ];

  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: items.length >= 3 }, plugins);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [selected, setSelected] = useState(0);
  const [expandedImage, setExpandedImage] = useState<string | null>(null);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelected(emblaApi.selectedScrollSnap());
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

  // Tapping a slide peeking in at the side brings it to the centre instead of
  // following its link. A swipe ends with a "click" too, usually over the slide
  // that just moved out of the centre, so a press that travelled isn't a tap.
  const pressX = useRef(0);
  const focusSlide = useCallback((index: number, e: React.MouseEvent) => {
    if (!emblaApi || index === emblaApi.selectedScrollSnap()) return;
    e.preventDefault();
    e.stopPropagation();
    if (Math.abs(e.clientX - pressX.current) > 8) return;
    emblaApi.scrollTo(index);
    emblaApi.plugins().autoplay?.reset();
  }, [emblaApi]);

  if (!items.length) return null;
  const peek = items.length > 1;

  const introduction = items.find((item): item is CarouselTextItem => item.type === "text");
  const slideStyle = {
    fontFamily: introduction?.fontFamily ?? "var(--font-body)",
    color: introduction?.textColor ?? "#A8C4A0",
    letterSpacing: introduction?.letterSpacing,
  };

  // Desktop: close to full width, so the carousel fills most of the screen.
  return (
    <div className="relative w-full max-w-3xl md:max-w-[min(92vw,1500px)] mx-auto">
      {/* Carousel */}
      <div className={`embla home-carousel-viewport ${peek ? "home-carousel-peek -mx-4 md:mx-0" : ""}`} ref={emblaRef}>
        <div className="embla__container" style={slideStyle}>
          {items.map((item, index) => {
            const active = !peek || index === selected;
            return (
              <div
                key={item.id}
                className={`embla__slide ${peek ? "px-2 md:px-3" : "px-10 md:px-4"}`}
                onPointerDownCapture={peek ? (e) => { pressX.current = e.clientX; } : undefined}
                onClickCapture={peek ? (e) => focusSlide(index, e) : undefined}
                aria-hidden={active ? undefined : true}
              >
                {/* Each slide is a card: the page colour, partly see-through,
                    with its content centred both ways. Neighbours peek in
                    dimmed and slightly smaller. Styled on this inner box:
                    Embla moves the slide itself when looping. */}
                <div
                  className={`h-full flex flex-col items-center justify-center [&>*]:w-full rounded-md border border-white/10 backdrop-blur-sm shadow-lg shadow-black/30 px-3 py-4 md:px-8 md:py-6 transition-[opacity,transform] duration-500 ease-out ${
                    active ? "opacity-100 scale-100" : "opacity-40 scale-[0.92] cursor-pointer"
                  }`}
                  style={{ backgroundColor: `color-mix(in srgb, ${cardColor} 75%, transparent)` }}
                >
                  <SlideContent item={item} onExpand={setExpandedImage} />
                </div>
              </div>
            );
          })}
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
        side === "left" ? "left-0 md:left-4" : "right-0 md:right-4"
      }`}
    >
      <Icon size={22} strokeWidth={1.25} />
    </button>
  );
}

// ─── Framed slide image ───────────────────────────────────────────────────────
// The photo always shows whole (object-contain), whatever its shape. Any room
// left in the frame is filled by a blurred, darkened copy of the same photo,
// so a tall flyer or wide banner sits on its own colours, not on empty bars.
// The frame's size never depends on the photo, so slides don't jump as they load.
function FramedImage({
  src,
  alt,
  frameClassName,
  sizes,
  unoptimized,
  onError,
  children,
}: {
  src: string;
  alt: string;
  frameClassName: string;
  sizes: string;
  unoptimized?: boolean;
  onError?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden rounded-sm w-full ${frameClassName}`}>
      {/* Decorative backdrop: hidden from screen readers and clicks. A tiny
          copy is enough since it's blurred (Instagram's is the same file). */}
      <div aria-hidden="true" className="absolute -inset-5 pointer-events-none">
        <Image
          src={src}
          alt=""
          fill
          sizes="64px"
          unoptimized={unoptimized}
          className="object-cover object-center"
          style={{ filter: "blur(24px) brightness(0.6)" }}
        />
      </div>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        unoptimized={unoptimized}
        onError={onError}
        className="relative z-[1] object-contain object-center"
      />
      {children}
    </div>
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
        className="inline-block px-6 py-2.5 border border-current text-inherit text-sm uppercase hover:bg-white/10 transition-colors rounded-sm"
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
      <div className="py-8 px-1 md:py-10 md:px-6" style={{ textAlign: align }}>
        {/* On phones the slide is narrow, so .carousel-text (globals.css) caps the
            size and tightens the spacing a long paragraph gets on desktop. */}
        <p
          style={{
            fontFamily: t.fontFamily ?? "inherit",
            fontSize:   t.fontSize ? `${t.fontSize}px` : undefined,
            color:      t.textColor ?? undefined,
            letterSpacing: t.letterSpacing ?? undefined,
          }}
          className={`carousel-text leading-relaxed ${!t.fontSize ? "text-2xl md:text-4xl" : ""} ${t.text.length > 140 ? "carousel-text--long" : ""}`}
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
          className={`relative w-full max-w-xl md:max-w-none ${img.expandedImageUrl ? "cursor-pointer" : ""}`}
          onClick={() => img.expandedImageUrl && onExpand(img.expandedImageUrl)}
        >
          {/* Phone: a 4:5 frame capped so the button below still fits on
              screen. Tablet/desktop: as tall as the screen allows with the
              caption and button still in view (24rem to 60rem). */}
          <FramedImage
            src={img.imageUrl}
            alt={img.altText ?? "Promotion"}
            sizes="(max-width: 767px) 100vw, 576px"
            frameClassName="aspect-[4/5] max-h-[calc(100dvh-310px)] md:aspect-auto md:h-[clamp(24rem,calc(100dvh-380px),60rem)] md:max-h-none"
          />
          {img.expandedImageUrl && (
            <p className="text-center text-sm mt-2 uppercase">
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
          style={{ color: item.textColor ?? "inherit" }}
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
        <div className="flex justify-center py-2">
          <FramedImage
            src={imageUrl}
            onError={() => setFailedImage(imageUrl)}
            alt="Instagram post"
            unoptimized
            sizes="(max-width: 767px) 100vw, 576px"
            frameClassName="max-w-xl h-80 md:max-w-none md:h-[clamp(24rem,calc(100dvh-380px),60rem)]"
          >
            <div className="absolute top-2 right-2 z-[2] text-white/80 group-hover:text-white transition-colors">
              <InstagramIcon size={18} />
            </div>
          </FramedImage>
        </div>
        {truncated && (
          <p className="mx-auto max-w-md px-4 text-center text-sm leading-relaxed" style={{ color: item.textColor ?? "inherit" }}>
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
        : { formId: item.formId, formName: item.title, data: values, website: new FormData(e.currentTarget).get("website") };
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
        <p className="text-sm mt-2">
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
                fontFamily:  item.titleFontFamily ?? "inherit",
                fontSize:    item.titleFontSize ? `${item.titleFontSize}px` : "1.25rem",
                color:       item.titleColor ?? "inherit",
                textAlign:   item.titleAlignment ?? "center",
              }}
            >
              {item.title}
            </h3>
          )}
          {item.description && (
            <p
              className="mb-4 leading-relaxed"
              style={{
                fontSize:  item.descriptionFontSize ? `${item.descriptionFontSize}px` : "0.875rem",
                color:     item.descriptionColor ?? "inherit",
                textAlign: item.titleAlignment ?? "center",
              }}
            >
              {item.description}
            </p>
          )}
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <input type="text" name="website" hidden tabIndex={-1} autoComplete="off" />
        {item.fields.map((field) => (
          <div key={field.id}>
            <label htmlFor={`${formInstance}-${field.id}`} className="block text-sm mb-1 uppercase">
              {field.label}{field.required && " *"}
            </label>
            {field.type === "textarea" ? (
              <textarea
                id={`${formInstance}-${field.id}`}
                required={field.required}
                rows={3}
                value={values[field.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                className="w-full bg-transparent border-b border-current/70 focus:border-current outline-none py-1 text-sm resize-none transition-colors"
              />
            ) : (
              <input
                id={`${formInstance}-${field.id}`}
                autoComplete={field.type === "email" ? "email" : undefined}
                type={field.type === "email" ? "email" : field.type === "phone" ? "tel" : "text"}
                required={field.required}
                value={values[field.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                className="w-full bg-transparent border-b border-current/70 focus:border-current outline-none py-1 text-sm transition-colors"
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
          className="mt-4 w-full py-2.5 border border-current bg-transparent text-inherit text-sm uppercase hover:bg-white/10 transition-colors disabled:opacity-50"
        >
          {loading ? "Sending..." : item.submitLabel || "Submit"}
        </button>
      </form>
    </div>
  );
}
