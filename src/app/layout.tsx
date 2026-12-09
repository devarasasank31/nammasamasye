import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import ClientLayout from "@/components/ClientLayout";

export const metadata: Metadata = {
  title: "ನಮ್ಮ ಸಮಸ್ಯೆ - Namma Samasye",
  description: "An anonymous citizen assistant for everyday problems in Bengaluru. Speak your language, report your problem, track your incident.",
  manifest: "/manifest.json",
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#B3262D",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('ns_theme');
                  var lang = localStorage.getItem('ns_language') || 'en';
                  var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var isDark = theme === 'dark' || (theme === 'system' && systemDark);
                  if (isDark) document.documentElement.classList.add('dark');
                  document.documentElement.classList.add('lang-' + lang);
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="mobile-full antialiased">
        <Providers>
          <ClientLayout>
            {children}
          </ClientLayout>
        </Providers>
      </body>
    </html>
  );
}