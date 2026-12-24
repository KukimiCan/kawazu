// src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BookProvider } from "@/contexts/BookContext";
import { DisplayProvider } from "@/contexts/DisplayContext";
import Header from "@/components/Header";
import { SITE_DESCRIPTION, siteUrl } from "@/lib/site";

const TITLE = "kawazu — 題名を伏せて、冒頭から出会う";

// viewport-fit=cover lets the env(safe-area-inset-*) paddings take effect on notched phones.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: TITLE, template: "%s | kawazu" },
  description: SITE_DESCRIPTION,
  applicationName: "kawazu",
  openGraph: {
    type: "website",
    locale: "ja_JP",
    siteName: "kawazu",
    title: TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: SITE_DESCRIPTION },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <head>
        <meta name="google-site-verification" content="THAOk5rR43WaoxYMrz1rNm2jUrkkRvaBHSbJKo7fNj8" />
      </head>
      <body>
        <DisplayProvider>
          <BookProvider>
            <Header />
            <main id="main-content" tabIndex={-1}>
              {children}
            </main>
          </BookProvider>
        </DisplayProvider>
      </body>
    </html>
  );
}
