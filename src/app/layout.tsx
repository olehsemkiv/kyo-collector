import type { Metadata } from "next";
import { Onest, Unbounded } from "next/font/google";
import { ThemeController } from "@/components/theme/theme-controller";
import { DEFAULT_THEME, THEME_SCRIPT, themeAttribute } from "@/components/theme/theme-script";
import "./globals.css";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin", "cyrillic"],
  weight: ["600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "kyo-collector",
  description: "Трекер колекції K-pop фотокарток",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="uk"
      data-theme={themeAttribute(DEFAULT_THEME)}
      className={`${onest.variable} ${unbounded.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeController />
        {children}
      </body>
    </html>
  );
}
