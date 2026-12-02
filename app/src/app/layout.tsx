import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TelegramBridge } from "@/components/app/TelegramBridge";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: "AboutIAmI",
  description: "Нотатки, план, цілі та ШІ-помічник в одному місці",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#20262D",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" className={`${inter.variable} dark h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        <TelegramBridge />
        {children}
      </body>
    </html>
  );
}
