import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data";
import { Gallery } from "@/components/tienda/gallery";
import { AddToCart } from "@/components/tienda/add-to-cart";
import { ProductGrid } from "@/components/tienda/product-card";
import { container } from "@/components/ui/styles";
import { site } from "@/config/site";
import { mercadoPagoConfigured } from "@/lib/payments/mercadopago";
import { formatPrice, whatsappLink } from "@/lib/format";
import { freeShippingMin } from "@/lib/shipping";

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await (await getStore()).getProductBySlug(slug);
  if (!p) return { title: "Producto" };
  const description = (p.description || site.description).slice(0, 160);
  const image = p.images[0]?.url;
  // Al compartir el link del producto se ve su foto, su nombre y la descripción.
  return {
    title: p.name,
    description,
    alternates: { canonical: `/producto/${p.slug}` },
    openGraph: { type: "website", title: p.name, description, url: `/producto/${p.slug}`, ...(image ? { images: [{ url: image, alt: p.name }] } : {}) },
  };
}

export default async function ProductoPage({ params }: PageProps<"/producto/[slug]">) {
  const { slug } = await params;
  const store = await getStore();
  const [product, settings] = await Promise.all([store.getProductBySlug(slug), store.getSettings()]);
  if (!product) notFound();
  const envioGratis = freeShippingMin(settings);
  // Consulta por WhatsApp con el nombre del producto ya escrito.
  const consulta = whatsappLink(settings.contact_whatsapp, `Hola, quiero consultar por ${product.name}.`);
  const related = product.category
    ? (await store.listProducts({ categorySlug: product.category.slug, limit: 5 })).filter((p) => p.id !== product.id).slice(0, 4)
    : [];

  return (
    <div className={`${container} pb-24 pt-6 lg:pb-0`}>
      <nav aria-label="Ruta" className="mb-6 text-[13px] text-crudo-100/60">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/productos" className="hover:text-crudo-100">Catálogo</Link></li>
          {product.category && (
            <>
              <li aria-hidden>/</li>
              <li><Link href={`/categoria/${product.category.slug}`} className="hover:text-crudo-100">{product.category.name}</Link></li>
            </>
          )}
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <Gallery images={product.images} name={product.name} />

        <div className="lg:sticky lg:top-24 lg:self-start">
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{product.name}</h1>
          <div className="mt-6">
            <AddToCart
              product={{ name: product.name, slug: product.slug, image_url: product.images[0]?.url ?? null }}
              variants={product.variants}
            />
            {consulta && (
              <a
                href={consulta}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 text-[15px] text-crudo-100/80 underline underline-offset-4 hover:text-crudo-100"
              >
                Consultar por WhatsApp
              </a>
            )}
          </div>
          <dl className="mt-10 space-y-1 text-[15px]">
            {[
              ["Pago", mercadoPagoConfigured() ? "Mercado Pago o transferencia" : "Transferencia bancaria"],
              ["Entrega", "Correo Argentino a todo el país o retiro en Brandsen"],
              ...(envioGratis !== null ? [["Envío gratis", `En compras desde ${formatPrice(envioGratis)}`]] : []),
              ["Arrepentimiento", "10 días corridos desde la entrega"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="text-crudo-100/60">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {product.description && (
        <section className="mt-20 max-w-3xl" aria-labelledby="titulo-descripcion">
          <h2 id="titulo-descripcion" className="text-[22px] font-semibold">Descripción</h2>
          <div className="mt-5 whitespace-pre-line text-lg leading-relaxed text-crudo-100/80">{product.description}</div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-24" aria-labelledby="titulo-relacionados">
          <h2 id="titulo-relacionados" className="mb-8 text-[22px] font-semibold">También te puede interesar</h2>
          <ProductGrid products={related} dark />
        </section>
      )}
    </div>
  );
}
