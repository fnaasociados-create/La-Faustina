import { redirect } from "next/navigation";

// La Vitrina ahora es la vista "Fotos" de Productos.
export default function Page() {
  redirect("/admin/productos?vista=fotos");
}
