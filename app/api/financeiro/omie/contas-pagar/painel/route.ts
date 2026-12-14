import { omieProxy } from "@/lib/omie-proxy"

export async function GET(req: Request) {
  return omieProxy("GET", `contas-pagar/painel?${new URL(req.url).searchParams}`)
}
