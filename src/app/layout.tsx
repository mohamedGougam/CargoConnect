import type { Metadata } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { InlineScript } from "@/components/ui/InlineScript";
import { UiAppearanceProvider } from "@/context/UiAppearanceContext";
import { APPEARANCE_BOOTSTRAP_SCRIPT } from "@/lib/ui/appearance";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CargoConnect — AI Maritime Platform",
  description:
    "See global maritime cargo activity and ask CargoConnect AI what you need to transport.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${fraunces.variable} h-full antialiased`}
      data-cc-ui="day"
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={APPEARANCE_BOOTSTRAP_SCRIPT} />
      </head>
      <body
        className="h-full overflow-y-auto font-sans"
        style={{
          backgroundColor: "var(--cc-page, #f6f3ed)",
          color: "var(--cc-page-fg, #152033)",
        }}
        suppressHydrationWarning
      >
        <UiAppearanceProvider>{children}</UiAppearanceProvider>
      </body>
    </html>
  );
}
