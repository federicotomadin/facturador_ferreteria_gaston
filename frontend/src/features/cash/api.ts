import { apiFetch } from '../../lib/api'
import type { PaymentMethod } from '../sales/types'

export interface ArqueoSaleRow {
  id: number
  total: string
  paymentMethod: PaymentMethod
  createdAt: string
  userName: string | null
}

export interface ArqueoWithdrawalRow {
  id: number
  amount: string
  beneficiaryName: string
  note: string | null
  createdAt: string
  userName: string | null
}

export interface ArqueoReport {
  date: string
  saleCount: number
  totalSales: string
  cashSalesTotal: string
  cashSaleCount: number
  transferSalesTotal: string
  transferSaleCount: number
  withdrawalsTotal: string
  expectedCashInDrawer: string
  sales: ArqueoSaleRow[]
  withdrawals: ArqueoWithdrawalRow[]
}

export function fetchArqueo(date: string) {
  const params = new URLSearchParams({ date })
  return apiFetch<ArqueoReport>(`/cash/arqueo?${params}`)
}

export function createWithdrawal(body: {
  amount: number
  beneficiaryName: string
  note?: string
}) {
  return apiFetch<ArqueoWithdrawalRow>('/cash/withdrawals', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}