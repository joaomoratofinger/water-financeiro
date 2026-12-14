import { omieProxy } from "@/lib/omie-proxy"

export async function POST() {
  return omieProxy("POST", "contas-pagar/sincronizar", {})
}
