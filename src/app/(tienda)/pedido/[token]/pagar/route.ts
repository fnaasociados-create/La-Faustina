import { NextResponse, type NextRequest } from "next/server";
import { mercadoPagoUrl } from "@/lib/checkout-flow";

/** Botón "Pagar con Mercado Pago" de la página del pedido: arma un link de pago nuevo y redirige. */
export async function GET(request: NextRequest, ctx: RouteContext<"/pedido/[token]/pagar">) {
  const { token } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new NextResponse("No encontrado", { status: 404 });
  const url = await mercadoPagoUrl(token);
  return NextResponse.redirect(url ?? new URL(`/pedido/${token}?mp=error`, request.url), 303);
}
