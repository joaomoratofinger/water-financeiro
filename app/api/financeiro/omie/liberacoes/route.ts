import { omieProxy } from "@/lib/omie-proxy"

export async function POST(req: Request) {
  return omieProxy("POST", "liberacoes", await req.json())
}
