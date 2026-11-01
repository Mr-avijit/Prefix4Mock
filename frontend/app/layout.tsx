import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import ToastProvider from "@/components/shared/ToastProvider";
import GlobalLoader from "@/components/shared/GlobalLoader";
import BackToTop from "@/components/shared/BackToTop";
import { AuthProvider } from "@/components/shared/AuthProvider";
import { ThemeProvider } from "@/components/shared/ThemeProvider";

const inter = localFont({
  src: "../public/fonts/Inter-VariableFont_wght.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});

const outfit = localFont({
  src: "../public/fonts/Outfit-VariableFont_wght.woff2",
  variable: "--font-outfit",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Prefix4Mock - Smart Practice for Competitive Exams",
  description:
    "Ace your WBCS, WB Police, and other competitive exams with Prefix4Mock. Smart mock tests, detailed analytics, and expert guidance.",
  robots: "index, follow",
  alternates: {
    canonical: "https://prefixmock.in",
  },
  openGraph: {
    title: "Prefix4Mock - Smart Practice for Competitive Exams",
    description:
      "Ace your WBCS, WB Police, and other competitive exams with Prefix4Mock. Smart mock tests, detailed analytics, and expert guidance.",
    url: "https://prefixmock.in",
    siteName: "Prefix4Mock",
    locale: "en_US",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      // scroll-smooth on <html> enables native CSS smooth scrolling for anchor links.
      className={`${inter.variable} ${outfit.variable} h-full antialiased dark scroll-smooth`}
      suppressHydrationWarning
    >
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=optional"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  const savedTheme = localStorage.getItem('theme');
                  const isDark = savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch (_) {}
              })();
            `
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground overflow-x-hidden selection:bg-indigo-500 selection:text-white">
        <ThemeProvider>
          <AuthProvider>
            <GlobalLoader />
            <ToastProvider />
            {children}
            <BackToTop />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
