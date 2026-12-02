import { API_URL } from "@/constants"
import { makeRequest } from "@/lib/requests-helper"
import { NextRequest, NextResponse } from "next/server"

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const query = new URL(req.url).searchParams
    const res = await makeRequest(
      "GET",
      `${API_URL}/financeiro/relatorios/ponto/${encodeURIComponent(id)}?${query}`,
    )
    return NextResponse.json(res.data)
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message ?? "Erro ao carregar folha de ponto" },
      { status: error?.status ?? 500 },
    )
  }
}
