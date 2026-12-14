import { omieProxy } from "@/lib/omie-proxy"

export async function PUT(req: Request) {
  return omieProxy("PUT", "mapeamentos", await req.json())
}
