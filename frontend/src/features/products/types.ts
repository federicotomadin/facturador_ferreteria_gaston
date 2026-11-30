export interface ProductCatalogItem {
  id: number
  code: string
  description: string
  salePrice: string
  costPrice: string | null
  stock: number
  minStock: number
  active: boolean
  categoryId: number | null
  categoryName: string | null
}

export interface ProductListResponse {
  items: ProductCatalogItem[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface UpdateProductPayload {
  description?: string
  costPrice?: number | null
  salePrice?: number
  stock?: number
  minStock?: number
  categoryId?: number | null
  active?: boolean
}