import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Fonts are bundled in src/app/fonts so the build never needs to reach Google Fonts.
const display = localFont({
  src: "./fonts/BricolageGrotesque-latin.woff2",
  weight: "400 600",
  display: "swap",
  variable: "--font-display",
});
const sans = localFont({
  src: "./fonts/InstrumentSans-latin.woff2",
  weight: "400 600",
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Seinlo: je volgende klant gaf vandaag een signaal",
  description:
    "Seinlo kijkt elke dag naar Nederlandse bedrijven en vertelt je welke nu marketinghulp nodig hebben, waarom, en wat je als eerste zegt.",
};

export const viewport: Viewport = { colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nl" className={`${display.variable} ${sans.variable}`}>
      <head>
        <meta name="color-scheme" content="light" />
      </head>
      <body className="sn-root">{children}</body>
    </html>
  );
}
