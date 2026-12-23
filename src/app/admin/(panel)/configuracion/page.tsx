import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import type { StoreSettings } from "@/lib/types";
import { saveSettingsAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field, label } from "@/components/ui/styles";

export const metadata = { title: "Configuración" };

const groups: { title: string; help: string; fields: [keyof StoreSettings, string, string?][] }[] = [
  {
    title: "Datos para transferencia",
    help: "Se muestran al cliente al confirmar su pedido. Revisalos con cuidado.",
    fields: [
      ["transfer_bank", "Banco"],
      ["transfer_holder", "Titular de la cuenta"],
      ["transfer_cuit", "CUIT del titular"],
      ["transfer_cbu", "CBU / CVU (22 dígitos)"],
      ["transfer_alias", "Alias"],
      ["transfer_instructions", "Instrucciones adicionales", "textarea"],
    ],
  },
  {
    title: "Envíos y comprobantes",
    help: "Envío gratis por Correo Argentino cuando la compra llega a este monto (en pesos, sin puntos; vacío = nunca). El WhatsApp de comprobantes es al que los clientes mandan la transferencia.",
    fields: [
      ["free_shipping_min", "Envío gratis desde $ (ej.: 100000)"],
      ["receipts_whatsapp", "WhatsApp para comprobantes (ej.: +54 9 2223 …)"],
      ["shipping_origin_cp", "Código postal de despacho"],
    ],
  },
  {
    title: "Contacto y retiro",
    help: "Aparecen en el pie de la tienda, en el checkout y en la página del pedido.",
    fields: [
      ["contact_email", "Email de contacto"],
      ["contact_whatsapp", "WhatsApp (ej.: +54 9 2223 …)"],
      ["contact_instagram", "Instagram (usuario, ej.: @lafaustina)"],
      ["pickup_address", "Dirección de retiro en Brandsen"],
      ["pickup_hours", "Días y horarios de retiro"],
    ],
  },
  {
    title: "Datos del proveedor (obligatorios para vender online)",
    help: "Razón social, CUIT y domicilio se muestran en el pie y en los términos y condiciones.",
    fields: [
      ["business_legal_name", "Razón social"],
      ["business_cuit", "CUIT"],
      ["business_address", "Domicilio comercial"],
    ],
  },
  {
    title: "Recomendación de compra a proveedores",
    help: "Cuánto pesa cada criterio al sugerir a quién comprar: precio (puesto en depósito), calidad, demora y reclamos. Ej.: 40,35,15,10.",
    fields: [["reco_weights", "Pesos (precio, calidad, demora, reclamos)"]],
  },
];

export default async function ConfiguracionPage() {
  await requireAdmin();
  const settings = await (await getAdminRepo()).getSettings();
  return (
    <>
      <PageHeader title="Configuración" description="Datos comerciales de la tienda. Ningún dato se inventa: lo que esté vacío se muestra como pendiente." />
      <ActionForm action={saveSettingsAction} className="space-y-6">
        {groups.map((g) => (
          <section key={g.title} className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="font-display font-semibold text-xl">{g.title}</h2>
            <p className="mb-4 text-sm text-carbon-500">{g.help}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {g.fields.map(([name, text, kind]) => (
                <div key={name} className={kind === "textarea" ? "sm:col-span-2" : ""}>
                  <label htmlFor={name} className={label}>{text}</label>
                  {kind === "textarea" ? (
                    <textarea id={name} name={name} rows={3} defaultValue={settings[name]} className={field} />
                  ) : (
                    <input id={name} name={name} defaultValue={settings[name]} className={field} />
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
        <SubmitButton>Guardar configuración</SubmitButton>
      </ActionForm>
    </>
  );
}
