import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number | string): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value));
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "-";
  // Dia sem hora ("2027-01-05"): new Date() leria como UTC e mostraria o dia anterior no Brasil.
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date.split("-").reverse().join("/");
  }
  try {
    return new Intl.DateTimeFormat("pt-BR").format(new Date(date));
  } catch {
    return "-";
  }
}
