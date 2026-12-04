import "./global.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Provider } from "@/components/provider";

// The app's brand font, copied in by the build (scripts/build.mjs).
const montserrat = localFont({
  src: "../fonts/Montserrat-VariableFont_wght.woff2",
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: { template: "%s | 6529 API docs", default: "6529 API docs" },
  description:
    "Guides and endpoint reference for building with the public 6529 API.",
  // A preview, not yet the public documentation.
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`dark ${montserrat.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col">
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
