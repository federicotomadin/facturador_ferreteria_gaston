import type { ProductSearchResult } from '../sales/types'
import type { ProductCatalogItem } from './types'

export function toSearchResult(product: ProductCatalogItem): ProductSearchResult {
  return {
    id: product.id,
    code: product.code,
    description: product.description,
    salePrice: product.salePrice,
    stock: product.stock,
    minStock: product.minStock,
    categoryName: product.categoryName,
  }
}