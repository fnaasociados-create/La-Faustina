import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { createProductAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { NewProductSupplier } from "@/components/admin/new-product-supplier";

export const metadata = { title: "Nuevo producto" };

export default async function NuevoProductoPage() {
  await requireAdmin();
  const repo = await getAdminRepo();
  const [categories, suppliers] = await Promise.all([repo.listCategories(), repo.listSuppliers()]);
  const known = suppliers.map((s) => ({ name: s.name, phone: s.whatsapp }));
  return (
    <>
      <Link href="/admin/productos" className="text-sm text-cuero hover:underline">← Productos</Link>
      <PageHeader title="Nuevo producto" description="Nombre, precio, stock y, si querés, a quién se lo compramos. Al crearlo te lleva a las fotos." />
      <div className="rounded-lg border border-carbon/10 bg-white p-5">
        <ProductForm action={createProductAction} categories={categories} extra={<NewProductSupplier known={known} />} submitText="Crear producto" />
      </div>
    </>
  );
}
