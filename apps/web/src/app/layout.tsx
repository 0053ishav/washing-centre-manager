import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Washing Centre Manager | Run Your Washing Centre Better",
    template: "%s | Washing Centre Manager",
  },
  description:
    "Manage wash jobs, customers, vehicles, payments, and your team in one organised workspace. Washing Centre Manager is built for everyday washing centre operations.",
  applicationName: "Washing Centre Manager",
  keywords: [
    "washing centre management",
    "car wash management",
    "wash job tracking",
    "car wash payments",
    "washing centre software",
  ],
  openGraph: {
    type: "website",
    siteName: "Washing Centre Manager",
    title: "Washing Centre Manager | Run Your Washing Centre Better",
    description:
      "Keep wash jobs, customers, vehicles, and collections organised in one simple workspace.",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Washing Centre Manager",
      },
    ],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
