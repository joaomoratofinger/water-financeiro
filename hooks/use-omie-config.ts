"use client"

import { useCallback, useEffect, useState } from "react"
import { mensagemErro, omieFetch, type OmieConfig } from "@/lib/omie"

/** `config` fica null enquanto carrega ou se a leitura falhar (ver `erro`). */
export function useOmieConfig() {
  const [config, setConfig] = useState<OmieConfig | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    try {
      setConfig(await omieFetch<OmieConfig>("config"))
      setErro(null)
    } catch (e) {
      setErro(mensagemErro(e))
    }
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  return { config, setConfig, empresas: config?.empresas ?? [], erro, recarregar }
}
