import type { Metadata } from "next";
import { getStore } from "@/lib/data";
import { CheckoutForm } from "@/components/tienda/checkout-form";
import { container } from "@/components/ui/styles";
import { freeShippingMin } from "@/lib/shipping";
import { mercadoPagoConfigured } from "@/lib/payments/mercadopago";
import type { PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false } };

export default async function CheckoutPage() {
  const settings = await (await getStore()).getSettings();
  // Mercado Pago aparece solo cuando sus credenciales están cargadas en el servidor.
  const paymentMethods: PaymentMethod[] = mercadoPagoConfigured() ? ["mercadopago", "transferencia"] : ["transferencia"];
  return (
    <div className={`pagina-pago ${container} pt-12 sm:pt-16`}>
      <h1 className="text-5xl sm:text-6xl">Finalizar compra</h1>
      <p className="mb-10 mt-3 text-lg text-crudo-100/60">Completá tus datos y elegí cómo pagar. Al confirmar, tu pedido queda registrado y reservamos el stock.</p>
      <CheckoutForm
        pickupAddress={settings.pickup_address}
        pickupHours={settings.pickup_hours}
        freeShippingMin={freeShippingMin(settings)}
        paymentMethods={paymentMethods}
      />
    </div>
  );
}
