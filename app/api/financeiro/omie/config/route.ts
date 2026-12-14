import { omieProxy } from "@/lib/omie-proxy"

export async function GET() {
  return omieProxy("GET", "config")
}
