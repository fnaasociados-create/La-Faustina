import type { NextConfig } from "next";

// Si hay un proyecto de Supabase configurado, permitimos sus imágenes públicas
// (bucket "product-images") en next/image.
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // Permite builds de prueba en otra carpeta sin pisar al servidor de desarrollo.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Usamos renderizado dinámico clásico: los datos de catálogo, stock y
  // pedidos siempre se leen frescos de la base en cada request.
  images: {
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  experimental: {
    serverActions: {
      // Subida de imágenes de producto desde el panel (se comprimen en el navegador).
      bodySizeLimit: "6mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
