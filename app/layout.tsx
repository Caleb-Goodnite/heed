import type { Metadata, Viewport } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";

const lora = Lora({ subsets: ["latin"], weight: ["400", "500"], style: ["normal", "italic"], variable: "--font-lora" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "heed — sermon notes", template: "%s · heed" },
  description: "A quiet notebook for sermon notes that helps you move from hearing to doing.",
  appleWebApp: { capable: true, title: "heed", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EBE4D8" },
    { media: "(prefers-color-scheme: dark)", color: "#161513" },
  ],
};

// Runs before paint so the chosen theme never flashes.
const THEME = `try{var s=JSON.parse(localStorage.getItem('heed-settings')||'{}');document.documentElement.dataset.theme=s.theme||'system';document.documentElement.dataset.size=s.textSize||'m'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${lora.variable} ${inter.variable}`} data-theme="system" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
