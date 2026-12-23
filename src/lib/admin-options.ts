import "server-only";
import type { AdminRepository } from "@/lib/data/types";
import type { VariantGroup } from "@/components/admin/offer-fields";

/** Opciones para elegir "nuestro producto" en una oferta de proveedor. */
export async function variantGroups(repo: AdminRepository): Promise<VariantGroup[]> {
  const products = await repo.listProducts();
  return products
    .filter((p) => p.variants.length)
    .map((p) => ({ product: p.name, variants: p.variants.map((v) => ({ id: v.id, name: v.name })) }));
}

export type PickerOption = {
  id: string;
  label: string;
  /** Nombre de la categoría, para buscar también por ella. */
  group: string;
  price: number;
  stock: number;
  image: string | null;
};

/** Productos para el buscador con foto (venta rápida, piezas de combo). */
export function pickerOptions(products: Awaited<ReturnType<AdminRepository["listProducts"]>>): PickerOption[] {
  return products
    .flatMap((p) =>
      p.variants.map((v) => ({
        id: v.id,
        label: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name,
        group: p.category_name ?? "Sin categoría",
        price: v.price,
        stock: v.stock,
        image: p.images[0]?.url ?? null,
      })),
    )
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
}
