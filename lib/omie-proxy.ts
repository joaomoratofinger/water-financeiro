import { API_URL } from "@/constants"
import { makeRequest } from "@/lib/requests-helper"
import { NextResponse } from "next/server"

export async function omieProxy(type: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  try {
    const res = await makeRequest(type, `${API_URL}/financeiro/omie/${path}`, body)
    return NextResponse.json(res?.data ?? null)
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message ?? "Erro na integração com o Omie" },
      { status: error?.status ?? 500 },
    )
  }
}
