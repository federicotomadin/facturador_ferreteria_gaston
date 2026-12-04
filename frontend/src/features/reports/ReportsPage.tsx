import { type ReactNode, useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { formatCurrency, formatDateTime } from '../../lib/format'
import { formatQuantity } from '../../lib/quantity'
import { type Category, listCategories } from '../products/api'
import {
  fetchSalesReport,
  fetchStockReport,
  sendWeeklyReportEmail,
  type SalesReport,
  type StockReport,
  type StockReportScope,
} from './api'
import { PrintReport, printPage } from './PrintReport'

const SCOPE_LABEL: Record<StockReportScope, string> = {
  low: 'Bajo el mínimo',
  category: 'Por categoría',
  full: 'Stock completo',
}

export function ReportsPage() {
  const [tab, setTab] = useState<'stock' | 'sales'>('stock')
  const [categories, setCategories] = useState<Category[]>([])
  const [stockScope, setStockScope] = useState<StockReportScope>('low')
  const [categoryId, setCategoryId] = useState('')
  const [stockReport, setStockReport] = useState<StockReport | null>(null)
  const [salesReport, setSalesReport] = useState<SalesReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailStatus, setEmailStatus] = useState<string | null>(null)
  const [emailBusy, setEmailBusy] = useState(false)
  const [salesDays, setSalesDays] = useState(7)

  useEffect(() => {
    listCategories().then(setCategories, () => setCategories([]))
  }, [])

  const loadStock = async () => {
    setLoading(true)
    setError(null)
    try {
      setStockReport(
        await fetchStockReport(stockScope, categoryId ? Number(categoryId) : undefined),
      )
    } catch {
      setError('No se pudo generar el reporte de stock.')
    } finally {
      setLoading(false)
    }
  }

  const loadSales = async (days = salesDays) => {
    setLoading(true)
    setError(null)
    try {
      setSalesReport(await fetchSalesReport(days))
    } catch {
      setError('No se pudo generar el resumen de ventas.')
    } finally {
      setLoading(false)
    }
  }

  const onTab = (next: 'stock' | 'sales') => {
    setTab(next)
    setError(null)
    void (next === 'stock' ? loadStock() : loadSales(salesDays))
  }

  useEffect(() => {
    void loadStock()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sendEmail = async () => {
    if (!salesReport) await loadSales()
    setEmailBusy(true)
    setEmailStatus(null)
    try {
      const res = await sendWeeklyReportEmail()
      setEmailStatus(`Correo enviado a ${res.sent} de ${res.recipients} destinatarios.`)
    } catch (err) {
      setEmailStatus(err instanceof ApiError ? err.message : 'No se pudo enviar el correo.')
    } finally {
      setEmailBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="print:hidden">
        <h1 className="text-2xl font-semibold">Reportes</h1>
        <p className="mt-1 text-slate-600">Stock imprimible y resumen semanal de ventas.</p>
      </header>

      <TabList className="print:hidden">
        <TabButton active={tab === 'stock'} onClick={() => onTab('stock')}>
          Stock
        </TabButton>
        <TabButton active={tab === 'sales'} onClick={() => onTab('sales')}>
          Ventas
        </TabButton>
      </TabList>

      {tab === 'stock' && (
        <section className="space-y-4 print:hidden">
          <div className="flex flex-wrap items-end gap-4">
            <label className="block">
              <span className="text-sm font-medium">Tipo</span>
              <select
                value={stockScope}
                onChange={(e) => setStockScope(e.target.value as StockReportScope)}
                className="mt-1 block rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="low">Bajo el mínimo</option>
                <option value="category">Por categoría</option>
                <option value="full">Completo</option>
              </select>
            </label>
            {stockScope === 'category' && (
              <label className="block">
                <span className="text-sm font-medium">Categoría</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 block rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="">Elegí…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              disabled={loading || (stockScope === 'category' && !categoryId)}
              onClick={() => void loadStock()}
              className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              Actualizar
            </button>
            <button
              type="button"
              disabled={!stockReport?.rows.length}
              onClick={printPage}
              className="rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-50"
            >
              Imprimir / PDF
            </button>
          </div>
        </section>
      )}

      {tab === 'sales' && (
        <section className="flex flex-wrap items-end gap-3 print:hidden">
          <label className="block">
            <span className="text-sm font-medium">Días hacia atrás</span>
            <input
              type="number"
              min={1}
              max={90}
              value={salesDays}
              onChange={(e) => setSalesDays(Math.min(90, Math.max(1, Number(e.target.value) || 7)))}
              className="mt-1 w-28 rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSales(salesDays)}
            className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            Actualizar
          </button>
          <button
            type="button"
            disabled={!salesReport}
            onClick={printPage}
            className="rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-50"
          >
            Imprimir / PDF
          </button>
          <button
            type="button"
            disabled={emailBusy}
            onClick={() => void sendEmail()}
            className="rounded-lg border border-slate-300 px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
          >
            {emailBusy ? 'Enviando…' : 'Enviar resumen por email'}
          </button>
          {emailStatus && <p className="text-sm text-slate-700">{emailStatus}</p>}
        </section>
      )}

      {error && (
        <p role="alert" className="text-red-700 print:hidden">
          {error}
        </p>
      )}
      {loading && <p className="text-sm text-slate-500 print:hidden">Cargando…</p>}

      {tab === 'stock' && stockReport && (
        <PrintReport
          title={`Reporte de stock — ${SCOPE_LABEL[stockReport.scope]}`}
          subtitle={`${stockReport.rowCount} productos · ${formatDateTime(stockReport.generatedAt)}`}
        >
          <ReportTable
            rows={stockReport.rows.map((r) => ({
              code: r.code,
              description: r.description,
              category: r.categoryName,
              stock: formatQuantity(r.stock),
              min: String(r.minStock),
              price: Number(r.salePrice) > 0 ? formatCurrency(r.salePrice) : '—',
            }))}
          />
        </PrintReport>
      )}

      {tab === 'sales' && salesReport && (
        <PrintReport
          title="Resumen de ventas"
          subtitle={`${salesReport.period.from} al ${salesReport.period.to} · ${salesReport.saleCount} ventas · Total ${formatCurrency(salesReport.totalAmount)}`}
        >
          <p className="mb-4 text-sm text-slate-700">
            Efectivo: {formatCurrency(salesReport.cashAmount)} ({salesReport.cashSaleCount} ventas) ·
            Transferencia: {formatCurrency(salesReport.transferAmount)} ({salesReport.transferSaleCount}{' '}
            ventas)
          </p>
          <h3 className="mb-2 font-semibold">Productos vendidos</h3>
          <ReportTable
            rows={salesReport.lines.map((l) => ({
              code: l.code,
              description: l.description,
              category: null,
              stock: formatQuantity(l.quantity),
              min: '',
              price: formatCurrency(l.subtotal),
            }))}
            qtyHeader="Cant."
            priceHeader="Subtotal"
          />
          <h3 className="mb-2 mt-6 font-semibold">A reponer</h3>
          <ReportTable
            rows={salesReport.lowStock.map((r) => ({
              code: r.code,
              description: r.description,
              category: r.categoryName,
              stock: formatQuantity(r.stock),
              min: String(r.minStock),
              price: '—',
            }))}
          />
        </PrintReport>
      )}
    </div>
  )
}

function ReportTable({
  rows,
  qtyHeader = 'Stock',
  priceHeader = 'Precio',
}: {
  rows: {
    code: string
    description: string
    category: string | null
    stock: string
    min: string
    price: string
  }[]
  qtyHeader?: string
  priceHeader?: string
}) {
  if (!rows.length) return <p className="text-sm text-slate-600">Sin datos.</p>
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-slate-600">
          <th className="py-2 pr-2">Código</th>
          <th className="py-2 pr-2">Descripción</th>
          <th className="py-2 pr-2">Categoría</th>
          <th className="py-2 pr-2 text-right">{qtyHeader}</th>
          <th className="py-2 pr-2 text-right">Mín.</th>
          <th className="py-2 text-right">{priceHeader}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((r) => (
          <tr key={r.code + r.description}>
            <td className="py-1.5 pr-2 font-mono text-xs">{r.code}</td>
            <td className="py-1.5 pr-2">{r.description}</td>
            <td className="py-1.5 pr-2 text-slate-600">{r.category ?? '—'}</td>
            <td className="py-1.5 pr-2 text-right">{r.stock}</td>
            <td className="py-1.5 pr-2 text-right">{r.min || '—'}</td>
            <td className="py-1.5 text-right">{r.price}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TabList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`flex gap-2 ${className ?? ''}`}>{children}</div>
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-4 py-2 text-sm font-medium ${
        active ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
      }`}
    >
      {children}
    </button>
  )
}