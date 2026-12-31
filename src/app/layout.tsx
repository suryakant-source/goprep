import type { Metadata } from "next";
import { Baloo_2, Mukta } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Baloo 2 for headings and Mukta for text, as on the screens PDF (plan 10.0). Loaded
// by Next, so there is no external stylesheet and no layout shift.
const baloo = Baloo_2({ subsets: ["latin"], variable: "--font-baloo", display: "swap", weight: ["600", "700", "800"] });
const mukta = Mukta({ subsets: ["latin"], variable: "--font-mukta", display: "swap", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "Speaking Coach",
  description: "Practise spoken English with an AI voice agent.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${baloo.variable} ${mukta.variable}`}>
      <body className="bg-ground font-sans text-navy antialiased">{children}</body>
    </html>
  );
}
