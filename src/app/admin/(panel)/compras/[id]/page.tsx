import { redirect } from "next/navigation";

// Las órdenes de compra viejas se reemplazaron por "Pedidos a proveedores".
export default function Page() {
  redirect("/admin/mis-compras");
}
