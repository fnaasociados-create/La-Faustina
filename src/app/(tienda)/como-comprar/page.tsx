import type { Metadata } from "next";
import Link from "next/link";
import { btn } from "@/components/ui/styles";
import { mercadoPagoConfigured } from "@/lib/payments/mercadopago";
import { getStore } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { freeShippingMin } from "@/lib/shipping";

export const metadata: Metadata = { title: "Cómo comprar" };

function getSteps(conMercadoPago: boolean, envioGratis: number | null) {
  return [
  ["Elegí tus productos", "Navegá por categorías o usá el buscador. En cada producto elegí la variante (tamaño, color, talle) y sumala al carrito."],
  ["Completá tus datos", `En el checkout cargá tus datos y elegí si retirás en Brandsen o preferís envío a domicilio por Correo Argentino. El costo del envío se calcula con tu código postal${envioGratis !== null ? `, y es gratis en compras desde ${formatPrice(envioGratis)}` : ""}.`],
  ["Elegí cómo pagar", conMercadoPago
      ? "Con Mercado Pago (tarjeta de crédito, débito o dinero en cuenta) o por transferencia bancaria. Al confirmar, tu pedido queda registrado y reservamos el stock."
      : "Por transferencia bancaria. Al confirmar, tu pedido queda registrado y reservamos el stock."],
  ["Pagá", conMercadoPago
      ? "Con Mercado Pago el pago se confirma solo. Si transferís, mandanos el comprobante por WhatsApp desde la página de tu pedido y lo confirmamos cuando se acredita."
      : "Transferí y mandanos el comprobante por WhatsApp desde la página de tu pedido. Lo confirmamos cuando se acredita."],
  ["Retirá o recibí", "Despachamos por Correo Argentino y te dejamos el número de seguimiento en la página de tu pedido. Si elegiste retiro, coordinamos día y horario."],
  ] as const;
}

export default async function ComoComprarPage() {
  const settings = await (await getStore()).getSettings();
  const steps = getSteps(mercadoPagoConfigured(), freeShippingMin(settings));
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-16 sm:px-8">
      <h1 className="text-5xl sm:text-6xl">Cómo comprar</h1>
      <ol className="mt-12 space-y-10">
        {steps.map(([title, text], i) => (
          <li key={title} className="reveal grid grid-cols-[2.5rem_1fr] gap-4">
            <span className="text-2xl font-semibold tabular-nums text-crudo-100/60">{i + 1}</span>
            <div>
              <h2 className="text-2xl">{title}</h2>
              <p className="mt-2 text-[17px] leading-relaxed text-crudo-100/80">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-14">
        <Link href="/productos" className={btn.claro}>Ir al catálogo</Link>
      </div>
    </div>
  );
}
