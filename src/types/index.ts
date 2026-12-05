import type { ThemeName } from "@/lib/themes";

// ─── Business Info ───────────────────────────────────────────────────────────
export interface BusinessHours {
  label: string;    // e.g. "COFFEE" or "COCKTAILS"
  lines: string[];  // e.g. ["Mon - Sat | 7am - 12pm"]
}

export interface SiteSettings {
  phone: string;
  email: string;
  address: string;
  addressLine2: string;
  hours: BusinessHours[];
  socialLinks?: { label: string; url: string }[];
  /** Addresses that receive form-submission notification emails */
  notificationEmails?: string[];
}

// ─── Carousel ────────────────────────────────────────────────────────────────
export type CarouselItemType = "text" | "image" | "form" | "instagram";

export interface CarouselItemBase {
  id: string;
  type: CarouselItemType;
  order: number;
  active: boolean;
  startDate?: string;  // ISO datetime — slide hidden before this
  endDate?: string;    // ISO datetime — slide hidden after this
}

export interface CarouselTextItem extends CarouselItemBase {
  type: "text";
  text: string;
  textColor?: string;
  fontFamily?: string;       // CSS value e.g. "var(--font-display)"
  fontSize?: number;         // px
  letterSpacing?: string;    // e.g. "0.15em"
  alignment?: "left" | "center" | "right";
}

export interface CarouselImageItem extends CarouselItemBase {
  type: "image";
  imageUrl: string;
  expandedImageUrl?: string;
  altText?: string;
  linkLabel?: string;        // optional CTA button below the image
  linkUrl?: string;
  linkNewTab?: boolean;
}

export interface CarouselFormItem extends CarouselItemBase {
  type: "form";
  formId: string;
  purpose?: "mailing-list";
  title: string;
  description: string;
  headerImageUrl?: string;   // optional image shown above the form instead of title/description
  fields: FormField[];
  submitLabel: string;
  // Title typography
  titleFontFamily?: string;
  titleFontSize?: number;
  titleColor?: string;
  titleAlignment?: "left" | "center" | "right";
  // Description typography
  descriptionFontSize?: number;
  descriptionColor?: string;
}

export interface CarouselInstagramItem extends CarouselItemBase {
  type: "instagram";
  instagramUrl: string;
  captionOverride?: string;
  textColor?: string;
  linkLabel?: string;        // optional CTA button below the slide
  linkUrl?: string;
  linkNewTab?: boolean;
  // Cached on save / refresh — public site reads these, never hits Instagram directly
  cachedImageUrl?: string;
  cachedCaption?: string;
  fetchedAt?: string;
  lastFetchFailed?: boolean;
}

export type CarouselItem = CarouselTextItem | CarouselImageItem | CarouselFormItem | CarouselInstagramItem;

// ─── Forms ───────────────────────────────────────────────────────────────────
export interface FormField {
  id: string;
  label: string;
  type: "text" | "email" | "phone" | "textarea" | "select";
  required: boolean;
  options?: string[]; // for select type
}

export interface FormSchema {
  id: string;
  name: string;        // e.g. "Home Capture Form", "Events Inquiry"
  title: string;
  description: string;
  fields: FormField[];
  submitLabel: string;
  createdAt: string;
}

export interface FormSubmission {
  id: string;
  formId: string;
  formName: string;
  data: Record<string, string>;
  submittedAt: string;
}

// ─── Content Sections (About, Club, Shop, etc.) ──────────────────────────────
export interface ContentSection {
  id: string;
  order: number;
  title?: string;
  body?: string;
  imageUrl?: string;
  imageAlt?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  buttonNewTab?: boolean;
  // Optional per-field color overrides (hex strings)
  titleColor?: string;
  bodyColor?: string;
  buttonLabelColor?: string;
}

export interface PageContent {
  pageId: string;
  sections: ContentSection[];
  theme?: ThemeName;
}

// ─── Events ──────────────────────────────────────────────────────────────────
export interface CalendarEvent {
  id: string;
  title: string;
  start: string;      // ISO date string
  end?: string;
  allDay?: boolean;
  description?: string;
  imageUrl?: string;
  location?: string;
  visibleFrom?: string;   // ISO date — event hidden before this date
  visibleUntil?: string;  // ISO date — event hidden after this date
  // Optional CTA link (ticket purchase, RSVP, etc.)
  linkUrl?: string;
  linkLabel?: string;     // defaults to "More Info" when linkUrl is set
  linkNewTab?: boolean;   // default true
  // ─── Weekly recurrence ───
  // A recurring event is stored as ONE row. The public site expands it into the
  // next `recurrenceCount` occurrences at read time, so a weekly event never
  // becomes hundreds of rows. `start` is the date the series begins.
  recurrence?: "none" | "weekly";
  recurrenceDay?: number;    // 0 = Sunday … 6 = Saturday
  recurrenceCount?: number;  // how many upcoming occurrences to show at once
  seriesId?: string;         // set only on expanded occurrences → the parent row's id
}

// ─── Menu / Coffee ───────────────────────────────────────────────────────────
export interface MenuTab {
  id: string;
  label: string;
  order: number;
  active: boolean;
  // A "pdf" tab shows an uploaded printed menu (e.g. 4.25x11 cards) instead of
  // individual cocktails. Missing kind = "cocktails" (every tab before PDFs).
  // A "toast" tab is a text menu built live from Toast (src/lib/barmenu): names, descriptions and, when allowed,
  // prices, always matching what the bar sells. A "bible" tab is photo cards built from Bible testament chapters
  // (src/lib/barmenu/bible.ts): every word as on the printed menu, price from Toast.
  kind?: "cocktails" | "pdf" | "toast" | "bible";
  pdfUrl?: string;            // original PDF, offered as a download
  pdfPages?: MenuPdfPage[];   // pages pre-rendered to images at upload time
  /** Coming soon: before this moment (ISO) the tab shows as a preview with its launch date; after it, as a normal tab. */
  launchAt?: string;
  /** The tab this one replaces: hidden automatically once this one launches (the current season, say). */
  replacesTabId?: string;
  /** "toast" tabs: which Toast menus / sections it shows and how (src/lib/barmenu/compose.ts). */
  live?: BarTabConfig;
  // ── Filled in by the server for the page only, never saved ──
  /** Set while the tab is still coming soon. */
  comingSoon?: { launchAt: string; short: string; long: string };
  /** "toast" tabs: the menu, ready to show (prices already removed when hidden). */
  bar?: ComposedBarTab;
}

/** What the owner sets for one "Live from Toast" tab. */
export interface BarTabConfig {
  // ── "bible" chapters ──
  /** The testament the chapters come from (for the admin). */
  testamentId?: number;
  /** Bible chapter ids whose cocktails show here, in order (Refreshing + Milk Punches, say). */
  chapterIds?: number[];
  /** Item id (Toast "i_…" or Bible cocktail id) → photo picked in the website admin (wins over the Bible's photo). */
  photos?: Record<string, string>;
  /** Exactly these Bible cocktails, in this order (from the chapters above). Unset: every cocktail in chapter order. */
  pick?: number[];
  /** Bible cocktail ids left off this chapter. */
  hiddenCocktails?: number[];
  // ── Levels (Toast's own layout) ──
  /** A Toast-menu row is a main category (Cocktails, Beer, Wine & Cider…): its groups become tabs, their subgroups
   *  tabs inside. onePage: every group on one page, tap to open (the spirits list) instead of a tab each. */
  onePage?: boolean;
  /** Internal: a source section brings only itself, not its subgroups. */
  exact?: boolean;
  /** Show several top-level Toast groups as one section with a tab each (until Toast's own grouping arrives).
   *  Groups no longer on Toast are skipped, so it retires itself. */
  groupAs?: { label: string; ids: string[] }[];
  /** A sneak peek (coming-soon menu) shows as a tab inside this category row. */
  parentId?: string;
  /** Once a sneak peek launches, the category's groups whose name contains this disappear ("Fall Seasonal"). */
  replacesName?: string;
  /** A sneak peek staged in Toast: the category's group whose name contains this ("Christmas"), shown while still hidden
   *  in Toast. Until it's on Toast, the Bible subs below stand in. */
  toastName?: string;
  /** A sneak peek from the Bible: its tabs, each from Bible chapters (cocktails picked in the printed menu's order). */
  subs?: { label: string; chapterIds: number[]; pick?: number[] }[];
  // ── "toast" sections ──
  /** "cards": photo cards (seasonal cocktails, words from the Bible); "list": a text menu (default). */
  display?: "cards" | "list";
  /** Toast menu ids ("m_…": every section of that menu, new ones too) and section ids ("s_…"), in the order shown. */
  sources?: string[];
  /** Show prices (never possible for spirits: the Bible never sends spirit prices). Default true. */
  showPrices?: boolean;
  /** Show a cocktail photo next to an item when one of the site's cocktail cards has the same name. Default false. */
  showPhotos?: boolean;
  /** Items the Bible marks as 86'd: "show" (as normal), "tag" (with "Currently out"), "hide". Default "tag". */
  outOfStock?: "show" | "tag" | "hide";
  /** Sections start closed (tap to open). Default: closed when the tab has more than 20 items. */
  collapsed?: boolean | null;
  /** Section id → heading shown instead of Toast's name. */
  labels?: Record<string, string>;
  /** Section id → a note line under the heading. */
  notes?: Record<string, string>;
  hiddenSections?: string[];
  hiddenItems?: string[];
}

/** The /menu page's three levels, mirroring Toast: a menu (category), its groups (sections), their subgroups (tabs). */
export interface MenuCategory { id: string; label: string; sections: MenuSection[] }
export interface MenuSection { id: string; label: string; comingSoon?: { launchAt: string; short: string; long: string }; tabs: MenuTab[] }

export interface BarItem { id: string; name: string; description: string; price: string; out: boolean; imageUrl?: string; /** A cocktail shown as text until its section has photos: tap for its printed-menu details. */ detail?: MenuItem }
export interface BarSection { id: string; heading: string; note: string; sub: boolean; items: BarItem[] }
export interface ComposedBarTab { sections: BarSection[]; itemCount: number; collapsed: boolean; showPrices: boolean; pricesWithheld: boolean; updatedAt: string | null }

export interface MenuPdfPage {
  url: string;
  width: number;   // rendered pixel size — keeps the page's aspect ratio
  height: number;
}

export interface MenuItem {
  id: string;
  tabId: string;
  title: string;
  description?: string;
  carouselImageUrl?: string;  // cocktail photo shown on flip card front
  menuPageImageUrl?: string;  // kept for backward compat, not shown in flip design
  /** @deprecated use carouselImageUrl */
  imageUrl?: string;
  alt?: string;               // image alt text
  price?: string;
  order: number;
  active: boolean;
  // Back-of-card fields (shown when card is flipped)
  tagLine?: string;
  ingredients?: string;
  tastingNotes?: string;
  notableNotes?: string;
  // Optional per-field color overrides (hex strings)
  titleColor?: string;
  descriptionColor?: string;
  priceColor?: string;
  // ── Filled in by the server for the page only, never saved ──
  /** The chapter (tab) it's shown under, printed at the top of its details like the printed menu. */
  chapter?: string;
  /** "Coming Monday" while its chapter is still coming soon. */
  comingSoon?: string;
}

// ─── Home Page ───────────────────────────────────────────────────────────────
export interface HomeSettings {
  backgroundImageUrl?: string;
  backgroundTheme: ThemeName;
  carouselItems: CarouselItem[];
  autoAdvance?: boolean;         // default true
  autoAdvanceInterval?: number;  // seconds, default 6
}

// ─── Page Builder — Section types ────────────────────────────────────────────
export interface PageSectionBase {
  id: string;
  order: number;
  visible: boolean;
}

export interface TextSection extends PageSectionBase {
  type: "text";
  title?: string;
  titleColor?: string;
  titleSize?: number;       // px, default 32
  body?: string;
  bodyColor?: string;
  bodySize?: number;        // px, default 16
  alignment?: "left" | "center" | "right";
  buttonLabel?: string;
  buttonUrl?: string;
  buttonNewTab?: boolean;
  buttonColor?: string;
  buttonSize?: number;      // px, default 11
  paddingY?: number;        // px, default 48
  paddingX?: number;        // px, default 64
}

export interface ImageSection extends PageSectionBase {
  type: "image";
  imageUrl: string;
  altText?: string;
  caption?: string;
  layout?: "full" | "contained" | "left" | "right";
  aspectRatio?: "16:9" | "4:3" | "1:1" | "3:2";
  maxWidth?: number;        // %, default 100
  captionSize?: number;     // px, default 12
}

export interface CarouselSection extends PageSectionBase {
  type: "carousel";
  slides: CarouselItem[];
  autoplay?: boolean;
  autoplayInterval?: number;
}

export interface EventsSection extends PageSectionBase {
  type: "events";
  title?: string;
  maxItems?: number;
  showPastEvents?: boolean;
  titleSize?: number;       // px, default 32
  itemSize?: number;        // px, default 15
  paddingY?: number;        // px, default 48
  paddingX?: number;        // px, default 64
}

export interface CtaSection extends PageSectionBase {
  type: "cta";
  heading: string;
  subheading?: string;
  buttonLabel: string;
  buttonUrl: string;
  buttonNewTab?: boolean;
  bgColor?: string;
  textColor?: string;
  buttonColor?: string;
  headingSize?: number;     // px, default 40
  subheadingSize?: number;  // px, default 16
  buttonSize?: number;      // px, default 11
  paddingY?: number;        // px, default 64
  paddingX?: number;        // px, default 64
}

export interface SpacerSection extends PageSectionBase {
  type: "spacer";
  height: number;
}

export type PageSection =
  | TextSection
  | ImageSection
  | CarouselSection
  | EventsSection
  | CtaSection
  | SpacerSection;

export interface PageDocument {
  pageId: string;
  label: string;
  slug: string;
  theme?: ThemeName;
  customBg?: string;
  customText?: string;
  customMuted?: string;
  sections: PageSection[];
  updatedAt: string;
}

export interface PagesData {
  pages: PageDocument[];
}

// ─── Page Headers ────────────────────────────────────────────────────────────
export interface PageHeaderTab {
  id: string;
  label: string;
}

/** A section on the Events "Host Your Event" tab */
export interface HostSection {
  id: string;
  order: number;
  type: "text" | "pdf";
  // text
  title?: string;
  body?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  buttonNewTab?: boolean;
  // pdf
  pdfUrl?: string;
  pdfTitle?: string;
  pdfDownloadLabel?: string;  // button label, default "Download PDF"
}

export interface PageHeaderData {
  title: string;
  titleSize: number;       // px, default 72
  subtitle?: string;
  subtitleSize?: number;   // px, default 13
  bgImageUrl?: string;     // custom background image URL (overrides theme bg color)
  bgImageOpacity?: number; // 0–100, home page only: how strongly the background photo shows (default 35)
  tabs?: PageHeaderTab[];  // nav tabs within the page (events, shop)
  hostSections?: HostSection[];  // events page "Host Your Event" tab content
  theme?: ThemeName;       // page color palette; falls back to per-page default
  // Custom color overrides — take priority over named theme if all three are set
  customBg?: string;       // hex e.g. "#1A1F17"
  customText?: string;     // hex e.g. "#8A9A78"
  customMuted?: string;    // hex e.g. "#5a6a4a"
}

// ─── Site Config (Header / Footer) ───────────────────────────────────────────
export interface NavLink {
  id: string;
  label: string;
  href: string;
  visible: boolean;
  order: number;
  openInNewTab?: boolean;
}

export interface HeaderConfig {
  logoUrl?: string;             // Supabase Storage URL for the uploaded logo
  logoSize: number;
  mobileLogoSize: number;
  headerHeight: number;         // px, default 72
  mobileHeaderHeight: number;   // px, default 52
  bgColor: string;
  textColor: string;
  activeColor: string;
  borderColor: string;
  navFontSize: number;
  navLetterSpacing: string;
  navPaddingX: number;          // px per link, default 20
  navLinks: NavLink[];
}

export interface FooterConfig {
  bgColor: string;
  textColor: string;
  mutedColor: string;
  showHours: boolean;
  showContact: boolean;
  showSocialLinks: boolean;
  copyrightText?: string;
  /** Pop Up Zone link — deliberately footer-only, never in the header nav. */
  showPopupLink?: boolean;
  popupLinkLabel?: string;
  /** Passport link, beside the Pop Up Zone link. On unless switched off. */
  showPassportLink?: boolean;
}

export interface SiteConfig {
  header: HeaderConfig;
  footer: FooterConfig;
  updatedAt: string;
}
