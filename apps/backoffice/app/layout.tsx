import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import type { Viewport } from "next";
import { ThemeProvider } from 'next-themes'
import NavigationProgress from './_components/navigation-progress'
import ServiceWorkerRegister from './_components/service-worker-register'
import { ConnectionProvider } from '@/components/connection/connection-provider'
import { Toaster } from 'sonner'
import { RequiredGuard } from '@/components/ui/required-guard'

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hammielion Backoffice",
  description: "Dashboard manajemen untuk Hammielion Petshop",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Hammielion",
  },
  icons: {
    icon: "/icon.png",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#d97706",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <NavigationProgress />
          <ServiceWorkerRegister />
          <RequiredGuard />
          <ConnectionProvider>{children}</ConnectionProvider>
          <Toaster position="top-center" theme="system" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
