import { getStore } from "@/lib/data";
import { Header } from "@/components/tienda/header";
import { Footer } from "@/components/tienda/footer";
import { CartDrawer } from "@/components/tienda/cart-drawer";
import { WhatsappFlotante } from "@/components/tienda/whatsapp-flotante";
import { freeShippingMin } from "@/lib/shipping";

export default async function TiendaLayout({ children }: LayoutProps<"/">) {
  const store = await getStore();
  const [categories, settings] = await Promise.all([store.listCategories(), store.getSettings()]);
  return (
    <>
      <Header categories={categories} />
      <main id="contenido" className="tienda flex-1 bg-negro pb-28 text-crudo-100">{children}</main>
      <Footer categories={categories} settings={settings} />
      <CartDrawer freeShippingMin={freeShippingMin(settings)} />
      <WhatsappFlotante phone={settings.contact_whatsapp} />
    </>
  );
}
