import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Inter, as on CareerMonke (plan 10.0). Loaded by Next, so there is no external
// stylesheet and no layout shift.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Speaking Coach",
  description: "Practise spoken English with an AI voice agent.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-ground font-sans text-navy antialiased">{children}</body>
    </html>
  );
}
