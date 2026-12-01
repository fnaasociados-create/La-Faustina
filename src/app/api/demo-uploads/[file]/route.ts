import { readFile } from "node:fs/promises";
import path from "node:path";
import { getBackend } from "@/lib/env";

const TYPES: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

/** Sirve las imágenes subidas en modo DEMO (en Supabase se usan URLs públicas del bucket). */
export async function GET(_req: Request, ctx: RouteContext<"/api/demo-uploads/[file]">) {
  if (getBackend() !== "demo") return new Response("No encontrado", { status: 404 });
  const { file } = await ctx.params;
  const m = /^[0-9a-f-]{36}\.(webp|jpg|png)$/.exec(file);
  if (!m) return new Response("No encontrado", { status: 404 });
  try {
    const data = await readFile(path.join(process.cwd(), ".data", "uploads", file));
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": TYPES[m[1]], "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
