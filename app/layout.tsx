import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { AgentationToolbar } from "@/components/agentation-toolbar";
import { DialPanel } from "@/components/dial-panel";
import { INTRO_SCRIPT } from "@/lib/intro";
import "./globals.css";

const display = Schibsted_Grotesk({
  variable: "--font-display-src",
  // 500 landing copy, 600 numerals, 700 everything else (see the type roles in globals.css).
  weight: ["500", "600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Opal Electronics — Waitlist",
  description: "Dime is invitation only for now. Request your access.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the intro script sets data-intro on <html> before hydration.
    <html lang="en" className={`${display.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-display">
        {children}
        {process.env.NODE_ENV === "development" && (
          <>
            <AgentationToolbar />
            <DialPanel />
          </>
        )}
      </body>
    </html>
  );
}
