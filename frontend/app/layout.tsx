import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { APPEARANCE_BOOT_SCRIPT } from "./appearance";
import { Providers } from "./providers";
import "./globals.css";


export const metadata: Metadata = {
  title: "Personal Spending Tracker",
  description: "Upload statement PDFs and review spending with a richer dashboard.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};


export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
