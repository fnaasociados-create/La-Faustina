import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { createProductAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Nuevo producto" };

export default async function NuevoProductoPage() {
  await requireAdmin();
  const categories = await (await getAdminRepo()).listCategories();
  return (
    <>
      <Link href="/admin/productos" className="text-sm text-cuero hover:underline">← Productos</Link>
      <PageHeader title="Nuevo producto" description="Después de crearlo vas a poder cargar variantes, precios, stock e imágenes." />
      <div className="rounded-lg border border-carbon/10 bg-white p-5">
        <ProductForm action={createProductAction} categories={categories} submitText="Crear producto" />
      </div>
    </>
  );
}
