import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data";
import { site } from "@/config/site";
import type { StoreSettings } from "@/lib/types";
import { mercadoPagoConfigured } from "@/lib/payments/mercadopago";
import { HORAS_PARA_PAGAR } from "@/config/pagos";

/**
 * Textos legales BASE. Deben ser revisados por un profesional y completados
 * con los datos comerciales reales antes de vender (marcados como PENDIENTE).
 */
const PENDIENTE = (t: string) => <mark className="rounded bg-tierra px-1 text-cuero-800">[PENDIENTE: {t}]</mark>;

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
    body: () => (
      <>
        <p>Los datos que cargás al comprar (nombre, email, teléfono, DNI/CUIT y dirección) se usan exclusivamente para gestionar tu pedido, coordinar la entrega y comunicarnos con vos.</p>
        <p>No vendemos ni cedemos tus datos a terceros, salvo a la empresa de transporte cuando corresponda para realizar el envío.</p>
        <p>Podés solicitar el acceso, la rectificación o la supresión de tus datos en los términos de la Ley 25.326 de Protección de Datos Personales escribiéndonos a nuestros canales de contacto.</p>
        <p>{PENDIENTE("revisión profesional del texto")}</p>
      </>
    ),
  },
  arrepentimiento: {
    title: "Botón de arrepentimiento",
    body: (s) => (
      <>
        <p>Si compraste en {site.name}, podés revocar tu compra dentro de los <strong>10 días corridos</strong> contados desde que recibiste el producto, sin costo ni responsabilidad alguna (art. 34, Ley 24.240 y Resolución 424/2020).</p>
        <h2>Cómo solicitarlo</h2>
        <p>Envianos tu número de pedido, nombre y email por alguno de estos canales:</p>
        <ul>
          <li>Email: {s.contact_email || PENDIENTE("email de contacto")}</li>
          <li>WhatsApp: {s.contact_whatsapp || PENDIENTE("WhatsApp de contacto")}</li>
        </ul>
        <p>Dentro de las 24 horas te enviaremos un código de identificación de tu solicitud.</p>
        <p>{PENDIENTE("formulario en línea para registrar la solicitud — próxima versión")}</p>
      </>
    ),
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
