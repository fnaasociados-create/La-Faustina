import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data";
import { site } from "@/config/site";
import type { StoreSettings } from "@/lib/types";
import { mercadoPagoConfigured } from "@/lib/payments/mercadopago";
import { HORAS_PARA_PAGAR } from "@/config/pagos";
import { whatsappLink } from "@/lib/format";

/**
 * Textos legales de la tienda (Ley 24.240, Código Civil y Comercial y Ley 25.326).
 * Los datos de la empresa (razón social, CUIT, domicilio) salen de Configuración
 * y solo se muestran si están cargados.
 */

const pages: Record<string, { title: string; body: (s: StoreSettings) => React.ReactNode }> = {
  terminos: {
    title: "Términos y condiciones",
    body: (s) => (
      <>
        <p>Estos términos regulan las compras realizadas en {site.name}. Al confirmar un pedido, aceptás estas condiciones.</p>
        <h2>Proveedor</h2>
        <p>
          {s.business_legal_name || site.name}
          {s.business_cuit ? <> · CUIT {s.business_cuit}</> : null}
          {s.business_address ? <> · Domicilio: {s.business_address}</> : <> · Brandsen, Buenos Aires</>}.
          {s.contact_email || s.contact_whatsapp ? <> Contacto: {[s.contact_email, s.contact_whatsapp && `WhatsApp ${s.contact_whatsapp}`].filter(Boolean).join(" · ")}.</> : null}
        </p>
        <h2>Precios y pago</h2>
        <p>Los precios están expresados en pesos argentinos. {mercadoPagoConfigured() ? "Los medios de pago disponibles son Mercado Pago y transferencia bancaria." : "El medio de pago disponible es la transferencia bancaria."} El pedido se confirma una vez acreditado el pago.</p>
        <h2>Stock</h2>
        <p>Al registrar el pedido reservamos el stock. Tenés {HORAS_PARA_PAGAR} horas desde que hacés el pedido para transferir y mandarnos el comprobante. Si en ese plazo no recibimos el pago, el pedido se cancela automáticamente y el stock se libera.</p>
        <h2>Entregas</h2>
        <p>Podés retirar en Brandsen (Buenos Aires) sin costo o pedir envío a domicilio a todo el país por Correo Argentino. El costo del envío se calcula según el código postal de destino y se muestra antes de confirmar la compra; el envío es gratis cuando la compra supera el monto informado en la tienda.</p>
        <h2>Revocación</h2>
        <p>Tenés derecho a revocar la compra dentro de los 10 días corridos desde la entrega del producto, sin dar motivos, conforme al art. 34 de la Ley 24.240 de Defensa del Consumidor. Podés hacerlo desde el Botón de arrepentimiento. El producto tiene que volver sin uso y en el mismo estado en que lo recibiste. Los gastos de devolución quedan a nuestro cargo y te devolvemos lo que pagaste.</p>
        <h2>Garantía y cambios</h2>
        <p>Todos los productos tienen la garantía legal de 6 meses desde la entrega por defectos o fallas (art. 11, Ley 24.240).</p>
        <p>Si un producto llega con un defecto o falla dentro de ese plazo, escribinos con tu número de pedido y fotos del problema. Podés pedir que lo reparemos, que lo cambiemos por otro igual o que te devolvamos lo que pagaste, y nos hacemos cargo del envío.</p>
        <p>Las vetas, diferencias de color y marcas propias de materiales naturales como la madera, la calabaza o el cuero no son defectos.</p>
        <p>Fuera de los 10 días del derecho de arrepentimiento, no hacemos cambios por gusto, color o modelo: solo por defecto del producto.</p>
      </>
    ),
  },
  privacidad: {
    title: "Política de privacidad",
    body: (s) => (
      <>
        <h2>Quién guarda tus datos</h2>
        <p>
          {s.business_legal_name || site.name}, de Brandsen (Buenos Aires), es responsable de los datos que cargás en esta tienda.
          {s.contact_email || s.contact_whatsapp ? <> Podés escribirnos a {[s.contact_email, s.contact_whatsapp && `WhatsApp ${s.contact_whatsapp}`].filter(Boolean).join(" o ")}.</> : null}
        </p>
        <h2>Qué datos pedimos y para qué</h2>
        <p>Al comprar pedimos tu nombre, email, teléfono, dirección de entrega y, si querés, tu DNI o CUIT. Los usamos solo para registrar y preparar tu pedido, coordinar el pago y la entrega, atender cambios, garantías o reclamos, y comunicarnos con vos sobre esa compra.</p>
        {/* Si se agrega el píxel de Meta u otra medición, actualizar este párrafo. */}
        <p>El carrito se guarda en tu propio navegador hasta que confirmás el pedido. No usamos herramientas de publicidad ni de seguimiento en esta tienda.</p>
        <h2>Con quién los compartimos</h2>
        <p>No vendemos ni cedemos tus datos. Solo se los pasamos a la empresa de transporte cuando hay que hacer un envío.</p>
        <p>La tienda funciona sobre servicios de alojamiento de terceros (Supabase y Cloudflare), que pueden guardar los datos en servidores fuera de Argentina. Al hacer un pedido, aceptás que tus datos se guarden ahí, solo para lo que explicamos arriba.</p>
        <h2>Cuánto tiempo los guardamos</h2>
        <p>Los guardamos mientras sean necesarios para tu pedido, la garantía y cualquier reclamo, y por los plazos que exija la ley.</p>
        <h2>Tus derechos</h2>
        <p>Según la Ley 25.326 de Protección de Datos Personales, podés pedirnos ver qué datos tuyos tenemos, corregirlos, actualizarlos o borrarlos, escribiéndonos por los canales de contacto. El acceso es gratis cada seis meses, salvo que tengas un motivo legítimo para pedirlo antes. Respondemos un pedido de acceso dentro de los 10 días corridos y uno de corrección o borrado dentro de los 5 días hábiles.</p>
        <p>La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.</p>
      </>
    ),
  },
  arrepentimiento: {
    title: "Botón de arrepentimiento",
    body: (s) => {
      const wa = whatsappLink(s.contact_whatsapp, "Hola, quiero arrepentirme de mi compra. Mi nombre es: ... Número de pedido (si lo tengo): ...");
      const mail = s.contact_email
        ? `mailto:${s.contact_email}?subject=${encodeURIComponent("Botón de arrepentimiento")}&body=${encodeURIComponent("Quiero revocar mi compra.\nNombre:\nNúmero de pedido (si lo tengo):\n")}`
        : null;
      return (
        <>
          <p>Si compraste en {site.name}, podés revocar tu compra dentro de los <strong>10 días corridos</strong> contados desde que recibiste el producto, sin dar motivos y sin costo (art. 34 de la Ley 24.240 y art. 1110 del Código Civil y Comercial).</p>
          <h2>Cómo pedirlo</h2>
          <p>No hace falta tener cuenta ni hacer ningún trámite previo. Mandanos un mensaje por cualquiera de estos medios con tu nombre y, si lo tenés, el número de pedido:</p>
          <ul>
            {wa && <li><a href={wa} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Pedirlo por WhatsApp ({s.contact_whatsapp})</a></li>}
            {mail && <li><a href={mail} className="underline underline-offset-4">Pedirlo por email ({s.contact_email})</a></li>}
          </ul>
          <p>Dentro de las 24 horas te respondemos por el mismo medio con un código que identifica tu pedido de arrepentimiento.</p>
          <h2>Qué pasa después</h2>
          <p>Coordinamos con vos cómo devolver el producto. Tiene que volver sin uso y en el mismo estado en que lo recibiste. Los gastos de devolución quedan a nuestro cargo y te devolvemos lo que pagaste, por el mismo medio de pago.</p>
        </>
      );
    },
  },
};

export async function generateMetadata({ params }: PageProps<"/legales/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: pages[slug]?.title ?? "Legales" };
}

export default async function LegalPage({ params }: PageProps<"/legales/[slug]">) {
  const { slug } = await params;
  const page = pages[slug];
  if (!page) notFound();
  const settings = await (await getStore()).getSettings();
  return (
    <article className="mx-auto w-full max-w-2xl px-5 pt-16 text-[17px] leading-relaxed sm:px-8 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_li]:text-crudo-100/80 [&_p]:mb-4 [&_p]:text-crudo-100/80">
      <h1 className="mb-10 text-5xl sm:text-6xl">{page.title}</h1>
      {page.body(settings)}
    </article>
  );
}
