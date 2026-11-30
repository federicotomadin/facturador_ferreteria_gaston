import { apiFetch } from '../../lib/api'
import type { ProductSearchResult } from '../sales/types'
import type { ProductCatalogItem, ProductListResponse, UpdateProductPayload } from './types'

export interface Category {
  id: number
  name: string
}

export interface NewProduct {
  code: string
  description: string
  stock: number
  costPrice?: number
  salePrice?: number
  minStock?: number
  categoryId?: number
}

export function listCategories() {
  return apiFetch<Category[]>('/categories')
}

export function createProduct(product: NewProduct) {
  return apiFetch<ProductSearchResult>('/products', {
    method: 'POST',
    body: JSON.stringify(product),
  })
}

export function listProducts(params: {
  q?: string
  page?: number
  limit?: number
  categoryId?: number
  lowStockOnly?: boolean
  includeInactive?: boolean
}) {
  const search = new URLSearchParams()
  if (params.q?.trim()) search.set('q', params.q.trim())
  search.set('page', String(params.page ?? 1))
  search.set('limit', String(params.limit ?? 30))
  if (params.categoryId) search.set('categoryId', String(params.categoryId))
  if (params.lowStockOnly) search.set('lowStockOnly', 'true')
  if (params.includeInactive) search.set('includeInactive', 'true')
  return apiFetch<ProductListResponse>(`/products?${search}`)
}

export function getProduct(id: number) {
  return apiFetch<ProductCatalogItem>(`/products/${id}`)
}

export function updateProduct(id: number, patch: UpdateProductPayload) {
  return apiFetch<ProductCatalogItem>(`/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}
