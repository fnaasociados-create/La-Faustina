import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** Qué puede recorrer Google: toda la tienda menos el panel y las páginas de compra de cada cliente. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/carrito", "/checkout", "/pedido/", "/api/"] },
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
