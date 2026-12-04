import { apiFetch } from '../../lib/api'
import type { CartLine, PaymentMethod, ProductSearchResult, Sale } from './types'

export function searchProducts(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query, limit: '20' })
  return apiFetch<ProductSearchResult[]>(`/products/search?${params}`, { signal })
}

export function createSale(lines: CartLine[], paymentMethod: PaymentMethod) {
  return apiFetch<Sale>('/sales', {
    method: 'POST',
    body: JSON.stringify({
      paymentMethod,
      items: lines.map(({ product, quantity }) => ({ productId: product.id, quantity })),
    }),
  })
}
