import { apiFetch } from '../../lib/api'

export type StockMovementType = 'ENTRY' | 'ADJUSTMENT' | 'SALE' | 'INITIAL' | 'RETURN'

export interface LowStockProduct {
  id: number
  code: string
  description: string
  stock: number
  minStock: number
  categoryName: string | null
}

export interface StockMovement {
  id: number
  type: StockMovementType
  quantity: number
  stockAfter: number
  note: string | null
  remitoNumber: string | null
  supplierName: string | null
  createdAt: string
  userName: string | null
}

export interface MovementListResponse {
  items: StockMovement[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export function listLowStock(limit = 50) {
  return apiFetch<LowStockProduct[]>(`/stock/low?limit=${limit}`)
}

export function listMovements(productId: number, page = 1) {
  const params = new URLSearchParams({
    productId: String(productId),
    page: String(page),
    limit: '30',
  })
  return apiFetch<MovementListResponse>(`/stock/movements?${params}`)
}

export function createStockMovement(body: {
  productId: number
  type: 'ENTRY' | 'ADJUSTMENT'
  quantity: number
  note?: string
  remitoNumber?: string
  supplierName?: string
}) {
  return apiFetch<{
    product: { id: number; code: string; description: string; stock: number; minStock: number }
    movement: StockMovement
  }>('/stock/movements', { method: 'POST', body: JSON.stringify(body) })
}