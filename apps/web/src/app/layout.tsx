import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PsychCoach — practise therapeutic conversations",
    template: "%s · PsychCoach",
  },
  description:
    "An educational simulation for psychotherapy and counselling students. Practise with fictional AI clients and get evidence-linked reflective feedback.",
  applicationName: process.env.NEXT_PUBLIC_APP_NAME ?? "PsychCoach",
};

export const viewport: Viewport = { themeColor: "#111a2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-soft"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
