import { omieProxy } from "@/lib/omie-proxy"

export async function GET(_req: Request, context: { params: Promise<{ empresa: string }> }) {
  const { empresa } = await context.params
  return omieProxy("GET", `opcoes/${encodeURIComponent(empresa)}`)
}
