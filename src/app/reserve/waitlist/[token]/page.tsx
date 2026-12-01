import type { Metadata } from "next";
import PageThemeWrapper from "@/components/layout/PageThemeWrapper";
import { resolveTheme } from "@/lib/themes";
import type { ThemeName } from "@/lib/themes";
import { getPageHeader } from "@/lib/pageheaders";
import { getSiteSettings } from "@/lib/siteconfig";
import { getWaitlist, BibleError, UNAVAILABLE_MESSAGE } from "@/lib/reserve/bible";
import { isWaitlistToken } from "@/lib/reserve/format";
import type { WaitlistView } from "@/lib/reserve/types";
import WaitlistPageClient from "./WaitlistPageClient";

export const dynamic = "force-dynamic";

// A private page (from the waitlist emails): never indexed, and the token must not leak through Referer.
export const metadata: Metadata = {
  title: "Your waitlist spot",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const NOT_FOUND = "We couldn't find that waitlist entry. Check the link in your email, or call us.";

/** /reserve/waitlist/<token> — the link in the Bible's waitlist emails. Works even while new bookings are switched off. */
export default async function WaitlistPage({ params }: { params: { token: string } }) {
  const [header, settings] = await Promise.all([getPageHeader("reserve"), getSiteSettings()]);
  const themeName: ThemeName = header.theme ?? "green";
  const theme = resolveTheme(header);

  let entry: WaitlistView | null = null;
  let problem = "";
  if (!isWaitlistToken(params.token)) {
    problem = NOT_FOUND;
  } else {
    try {
      entry = await getWaitlist(params.token);
    } catch (e) {
      problem = e instanceof BibleError && e.status === 404 ? NOT_FOUND : e instanceof BibleError ? e.message : UNAVAILABLE_MESSAGE;
    }
  }

  return (
    <PageThemeWrapper
      fixedTheme={themeName}
      customBg={header.customBg}
      customText={header.customText}
      customMuted={header.customMuted}
      showIllustration={false}
      bgImageUrl={header.bgImageUrl}
    >
      <WaitlistPageClient
        token={entry ? params.token : ""}
        initial={entry}
        problem={problem}
        phone={settings.phone}
        theme={{ bg: theme.bg, text: theme.text, muted: theme.muted }}
      />
    </PageThemeWrapper>
  );
}
