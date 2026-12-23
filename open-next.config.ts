import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Sin caché de páginas: la tienda y el panel leen stock y precios frescos en cada visita.
export default defineCloudflareConfig();
