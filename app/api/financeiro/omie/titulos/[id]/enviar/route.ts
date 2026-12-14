import { omieProxy } from "@/lib/omie-proxy"

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  return omieProxy("POST", `titulos/${encodeURIComponent(id)}/enviar`, await req.json())
}
