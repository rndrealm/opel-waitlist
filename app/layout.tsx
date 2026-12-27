import type { Metadata } from "next";
import { Cormorant_SC, Inter_Tight } from "next/font/google";
import { INTRO_SCRIPT } from "@/lib/intro";
import "./globals.css";

// Stand-in for "Die Grotesk C" Medium until the licensed font files are added
// (then switch this to next/font/local with the same `variable`).
const display = Inter_Tight({
  variable: "--font-display-src",
  weight: "500",
  subsets: ["latin"],
});

// Printed member card only.
const card = Cormorant_SC({
  variable: "--font-card-src",
  weight: "500",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Opal Electronics — Waitlist",
  description: "Dime is invitation only for now. Request your access.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the intro script sets data-intro on <html> before hydration.
    <html lang="en" className={`${display.variable} ${card.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-display">{children}</body>
    </html>
  );
}
