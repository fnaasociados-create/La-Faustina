import { redirect } from "next/navigation";

// Sección vieja: ahora vive en el menú nuevo.
export default function Page() {
  redirect("/admin/mis-compras");
}
