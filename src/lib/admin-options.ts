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
