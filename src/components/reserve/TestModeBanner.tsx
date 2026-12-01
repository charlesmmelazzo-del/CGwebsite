/**
 * Shown through the whole paid flow when the Bible says this copy of the site
 * books in Stripe test mode (any site but the live one, i.e. staging).
 */
export default function TestModeBanner({ className = "" }: { className?: string }) {
  return (
    <div
      role="note"
      className={`p-3 text-sm leading-relaxed ${className}`}
      style={{ border: "2px dashed var(--rv-warn)", background: "color-mix(in srgb, var(--rv-warn) 16%, transparent)" }}
    >
      <p className="font-medium tracking-wide">TEST MODE: no real charges</p>
      <p className="mt-1 opacity-90">
        Pay with the test card <span className="whitespace-nowrap tabular-nums">4242 4242 4242 4242</span>, any future
        expiry date, any 3-digit code, any ZIP.
      </p>
    </div>
  );
}
