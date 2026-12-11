import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
});
const sans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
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
