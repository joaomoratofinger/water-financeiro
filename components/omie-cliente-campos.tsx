"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import type { OmieEmpresa } from "@/lib/omie"

export type OmieClienteForm = { cliente_documento: string; cliente_email: string; omie_empresa: string }

/** Dados do título que o Omie exige: CPF/CNPJ do cliente e a empresa (CNPJ) que vai receber. */
export function OmieClienteCampos({
  valor,
  onChange,
  empresas,
  empresaTravada,
}: {
  valor: OmieClienteForm
  onChange: (mudanca: Partial<OmieClienteForm>) => void
  empresas: OmieEmpresa[]
  empresaTravada?: boolean
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-1">
        <Label htmlFor="cliente_documento">CPF/CNPJ do cliente</Label>
        <Input
          id="cliente_documento"
          value={valor.cliente_documento}
          onChange={(e) => onChange({ cliente_documento: e.target.value })}
          placeholder="Obrigatório para o Omie"
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="cliente_email">E-mail do cliente</Label>
        <Input
          id="cliente_email"
          type="email"
          value={valor.cliente_email}
          onChange={(e) => onChange({ cliente_email: e.target.value })}
        />
      </div>
      {empresas.length > 1 && (
        <div className="space-y-1">
          <Label htmlFor="omie_empresa">Empresa no Omie</Label>
          <NativeSelect
            id="omie_empresa"
            value={valor.omie_empresa}
            disabled={empresaTravada}
            onChange={(e) => onChange({ omie_empresa: e.target.value })}
          >
            <option value="">Definir pela conta bancária</option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
    </div>
  )
}
