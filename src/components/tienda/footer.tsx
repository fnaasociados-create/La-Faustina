import Link from "next/link";
import { site } from "@/config/site";
import type { Category, StoreSettings } from "@/lib/types";
import { container } from "@/components/ui/styles";
import { Logo, MARCA_ID } from "@/components/ui/logo";
import { SelloCircular } from "@/components/marca/sellos";
import { formatPrice, instagramLink, whatsappLink } from "@/lib/format";
import { freeShippingMin } from "@/lib/shipping";

export function Footer({ categories, settings }: { categories: Category[]; settings: StoreSettings }) {
  const business = [settings.business_legal_name, settings.business_cuit && `CUIT ${settings.business_cuit}`, settings.business_address]
    .filter(Boolean)
    .join(" · ");
  const head = "rotulo mb-4 text-crudo-100/55";
  const link = "text-crudo-100/75 transition-colors hover:text-crudo-100";
  const wa = whatsappLink(settings.contact_whatsapp, "");
  const envioGratis = freeShippingMin(settings);
  const ig = instagramLink(settings.contact_instagram);

  return (
    <footer className="bg-negro-800 text-crudo-100">
      <div className={`${container} grid gap-12 py-16 md:grid-cols-[1.3fr_1fr_1fr_1fr]`}>
        <div className="space-y-5">
          <Logo light titulo />
          <p className="max-w-64 font-display text-lg italic leading-snug text-crudo-100/80">
            Mates, cuchillos y cuero elegidos a mano, despachados desde {site.origin}.
          </p>
          {envioGratis !== null && (
            <p className="text-[15px] text-crudo-100/80">Envío gratis en compras desde {formatPrice(envioGratis)}.</p>
          )}
          <span className="block w-28 text-crudo-100/35" aria-hidden>
            <SelloCircular id={MARCA_ID} uid="pie" size={112} />
          </span>
        </div>
        <div>
          <h2 className={head}>Catálogo</h2>
          <ul className="space-y-2.5 text-sm">
            {categories.map((c) => (
              <li key={c.id}><Link href={`/categoria/${c.slug}`} className={link}>{c.name}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className={head}>Ayuda</h2>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/como-comprar" className={link}>Cómo comprar</Link></li>
            <li><Link href="/legales/terminos" className={link}>Términos y condiciones</Link></li>
            <li><Link href="/legales/privacidad" className={link}>Política de privacidad</Link></li>
            <li><Link href="/legales/arrepentimiento" className="font-semibold text-crudo-100 underline decoration-crudo-100/50 underline-offset-4">Botón de arrepentimiento</Link></li>
          </ul>
        </div>
        <div>
          <h2 className={head}>Contacto</h2>
          <ul className="space-y-2.5 text-sm text-crudo-100/75">
            {settings.contact_whatsapp && (
              <li>
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className={link}>WhatsApp {settings.contact_whatsapp}</a>
                ) : (
                  <>WhatsApp {settings.contact_whatsapp}</>
                )}
              </li>
            )}
            {ig && (
              <li>
                <a href={ig} target="_blank" rel="noopener noreferrer" className={link}>Instagram</a>
              </li>
            )}
            {settings.contact_email && (
              <li>
                <a href={`mailto:${settings.contact_email}`} className={link}>{settings.contact_email}</a>
              </li>
            )}
            {settings.pickup_address && <li>Retiro: {settings.pickup_address}</li>}
            {!settings.contact_whatsapp && !settings.contact_email && <li>Datos de contacto pendientes de carga.</li>}
          </ul>
        </div>
      </div>
      <div>
        <div className={`${container} flex flex-col gap-1 py-5 text-xs text-crudo-100/55 sm:flex-row sm:justify-between`}>
          <span>{business || "Datos del proveedor (razón social, CUIT y domicilio) pendientes de carga."}</span>
          <span>Precios finales en pesos argentinos.</span>
        </div>
      </div>
    </footer>
  );
}
