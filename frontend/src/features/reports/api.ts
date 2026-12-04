import { apiFetch } from '../../lib/api'

export type StockReportScope = 'low' | 'category' | 'full'

export interface StockReportRow {
  code: string
  description: string
  categoryName: string | null
  stock: number
  minStock: number
  salePrice: string
}

export interface StockReport {
  generatedAt: string
  scope: StockReportScope
  categoryId: number | null
  rowCount: number
  rows: StockReportRow[]
}

export interface SalesReportLine {
  productId: number
  code: string
  description: string
  quantity: number
  subtotal: string
}

export interface SalesReport {
  generatedAt: string
  period: { from: string; to: string }
  saleCount: number
  totalAmount: string
  cashAmount: string
  cashSaleCount: number
  transferAmount: string
  transferSaleCount: number
  lines: SalesReportLine[]
  lowStock: StockReportRow[]
}

export function fetchStockReport(scope: StockReportScope, categoryId?: number) {
  const params = new URLSearchParams({ scope })
  if (categoryId) params.set('categoryId', String(categoryId))
  return apiFetch<StockReport>(`/reports/stock?${params}`)
}

export function fetchSalesReport(days = 7) {
  return apiFetch<SalesReport>(`/reports/sales?days=${days}`)
}

export function sendWeeklyReportEmail() {
  return apiFetch<{ sent: number; recipients: number }>('/reports/weekly-email/send', { method: 'POST' })
}