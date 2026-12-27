"use client";

/**
 * Inline boot script that runs during SSR HTML parse, then becomes inert
 * on the client so React 19 does not warn about script tags.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
