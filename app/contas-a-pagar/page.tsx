"use client"

import Link from "next/link"
import { ArrowUpCircle, Loader2 } from "lucide-react"
import { OmieLiberacoes } from "@/components/omie-liberacoes"
import { useOmieConfig } from "@/hooks/use-omie-config"

export default function ContasAPagarPage() {
  const { config, erro, recarregar } = useOmieConfig()

  return (
    <div className="flex flex-col h-full">
      <div className="page-detail-header">
        <div className="flex items-center gap-2">
          <ArrowUpCircle className="h-6 w-6 text-red-600 shrink-0" />
          <h1 className="text-xl sm:text-2xl font-bold">Contas a Pagar</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          As contas são lançadas, pagas e baixadas no Omie. Aqui é feita a liberação do pagamento.
        </p>
      </div>
      <div className="page-detail-content">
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
