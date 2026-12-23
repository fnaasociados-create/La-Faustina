import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { site } from "@/config/site";

import "./globals.css";

/** Cinzel: la tipografía del nombre "La Faustina". */
const marca = localFont({ src: "./fonts/cinzel-latin-600-normal.woff2", weight: "600", variable: "--font-cinzel", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  // Vista previa al compartir un link (WhatsApp, Instagram, Facebook): por defecto, la foto de portada.
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: site.name,
    images: [{ url: "/portada-caballos.jpg", width: 1920, height: 1255, alt: site.name }],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#54382a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`h-full antialiased ${marca.variable}`}>
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#contenido"
          className="sr-only rounded-full bg-carbon px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]"
        >
          Saltar al contenido
        </a>
        {children}
      </body>
    </html>
  );
}
