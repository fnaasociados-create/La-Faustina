import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/admin/page-header";
import { PackingStation } from "@/components/admin/packing-station";

export const metadata = { title: "Puesto de armado" };

export default async function ArmarPage() {
  const admin = await requireAdmin();
  return (
    <>
      <Link href="/admin/deposito" className="text-sm text-cuero hover:underline">← Depósito</Link>
      <PageHeader title="Puesto de armado" description={`Armando como ${admin.display_name}. Con lector de código de barras o escribiendo el código y Enter.`} />
      <PackingStation />
    </>
  );
}
