"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpCircle, Loader2 } from "lucide-react"
import { OmieLiberacoes } from "@/components/omie-liberacoes"
import { TitulosManager } from "@/components/titulos-manager"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOmieConfig } from "@/hooks/use-omie-config"

export default function ContasAPagarPage() {
  const [aba, setAba] = useState("liberacao")
  const { config, erro, recarregar } = useOmieConfig()

  const abas = (
    <Tabs value={aba} onValueChange={setAba} className="mb-4">
      <TabsList>
        <TabsTrigger value="liberacao">Liberação diária (Omie)</TabsTrigger>
        <TabsTrigger value="titulos">Títulos internos</TabsTrigger>
      </TabsList>
    </Tabs>
  )

  if (aba === "titulos") return <TitulosManager tipo="pagar" abas={abas} />

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <ArrowUpCircle className="h-6 w-6 text-red-600 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Contas a Pagar</h1>
        </div>
      </div>
      <div className="page-detail-content">
        {abas}
        {config && config.empresas.length > 0 ? (
          <OmieLiberacoes config={config} recarregarConfig={recarregar} />
        ) : config ? (
          <p className="text-sm text-muted-foreground">
            A integração com o Omie ainda não está configurada no servidor. Veja{" "}
            <Link href="/cadastros/omie" className="underline">
              Cadastros › Integração Omie
            </Link>
            .
          </p>
        ) : erro ? (
          <p className="text-sm text-destructive">{erro}</p>
        ) : (
          <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
            Carregando…
          </div>
        )}
      </div>
    </div>
  )
}
