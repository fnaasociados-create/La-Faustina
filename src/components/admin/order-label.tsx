import type { OrderDetail, StoreSettings } from "@/lib/types";
import { site } from "@/config/site";
import { formatOrderNumber } from "@/lib/format";
import { Barcode } from "./barcode";

/** Etiqueta de 10×15 cm: tipo de entrega, número escaneable, destinatario y lista para armar. */
export function OrderLabel({ order, settings }: { order: OrderDetail; settings: StoreSettings }) {
  const number = formatOrderNumber(order.number);
  const isPickup = order.shipping_method === "retiro";
  return (
    <section className="label-page flex flex-col bg-white p-[4mm] text-black" aria-label={`Etiqueta ${number}`}>
      <div className={`flex items-center justify-between px-[3mm] py-[2mm] ${isPickup ? "border-[0.6mm] border-black" : "bg-black text-white"}`}>
        <span className="text-[7mm] font-black tracking-wider">{isPickup ? "RETIRO" : "ENVÍO"}</span>
        <span className="font-mono text-[5mm] font-bold">{number}</span>
      </div>
      <div className="mt-[2mm] h-[16mm]"><Barcode value={number} className="h-full w-full" height={44} /></div>

      <div className="mt-[3mm] border-t-[0.4mm] border-black pt-[2mm]">
        <p className="text-[2.6mm] uppercase tracking-wider">{isPickup ? "Retira" : "Destinatario"}</p>
        <p className="text-[5mm] font-bold leading-tight">{order.customer_name}</p>
        {!isPickup && (
          <p className="text-[3.6mm] leading-snug">
            {order.address_street} {order.address_number}
            {order.address_apartment ? `, ${order.address_apartment}` : ""}
            <br />
            <strong>{order.address_postal_code}</strong> {order.address_city}, {order.address_province}
          </p>
        )}
        <p className="text-[3.4mm]">Tel. {order.customer_phone}</p>
      </div>

      <div className="mt-[2mm] flex-1 border-t-[0.4mm] border-black pt-[2mm]">
        <p className="text-[2.6mm] uppercase tracking-wider">Armar · {order.items.reduce((n, i) => n + i.quantity, 0)} unidades</p>
        <ul className="mt-[1mm] space-y-[0.8mm] text-[3.2mm] leading-tight">
          {order.items.map((i) => (
            <li key={i.id} className="flex gap-[2mm]">
              <span className="inline-block h-[3.2mm] w-[3.2mm] shrink-0 border-[0.3mm] border-black" aria-hidden />
              <span className="font-bold">{i.quantity}×</span>
              <span>{i.product_name} · {i.variant_name}{i.sku ? <span className="font-mono"> [{i.sku}]</span> : null}</span>
            </li>
          ))}
        </ul>
        {order.notes && <p className="mt-[1.5mm] text-[3mm] italic">Nota: {order.notes}</p>}
      </div>

      <div className="border-t-[0.4mm] border-black pt-[1.5mm] text-[2.6mm] leading-tight">
        <strong>Remite: {site.name}</strong>
        {settings.pickup_address ? ` · ${settings.pickup_address}` : ` · ${site.origin}`}
        {settings.contact_whatsapp ? ` · ${settings.contact_whatsapp}` : ""}
      </div>
    </section>
  );
}
