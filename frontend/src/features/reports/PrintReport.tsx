import type { ReactNode } from 'react'

export function PrintReport({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none">
      <header className="mb-4 border-b border-slate-200 pb-3 print:mb-2">
        <h2 className="text-xl font-semibold print:text-lg">{title}</h2>
        <p className="text-sm text-slate-600">Ferretería Gastón</p>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </header>
      {children}
    </div>
  )
}

export function printPage() {
  window.print()
}