import * as React from "react"
import { cn } from "@/lib/utils"

/** Select nativo: aceita opção vazia e lida bem com listas longas (busca por digitação). */
export const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "block h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50",
      className,
    )}
    {...props}
  />
))
NativeSelect.displayName = "NativeSelect"
