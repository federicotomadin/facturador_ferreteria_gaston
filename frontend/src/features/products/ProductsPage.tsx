import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatCurrency } from '../../lib/format'
import { formatQuantity } from '../../lib/quantity'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { NewProductForm } from './NewProductForm'
import { ProductSearch } from '../sales/ProductSearch'
import type { ProductSearchResult } from '../sales/types'
import { type Category, getProduct, listCategories, listProducts } from './api'
import { ProductEditPanel } from './ProductEditPanel'
import type { ProductCatalogItem } from './types'
import { toSearchResult } from './toSearchResult'

function newProductDraft(text: string) {
  const looksLikeCode = !/\s/.test(text) && /\d/.test(text)
  return looksLikeCode
    ? { code: text.replace(/^\*+|\*+$/g, ''), description: '' }
    : { code: '', description: text }
}

export function ProductsPage() {
  const navigate = useNavigate()
  const searchRef = useRef<HTMLInputElement>(null)
  const [selected, setSelected] = useState<ProductCatalogItem | null>(null)
  const [newProduct, setNewProduct] = useState<{ code: string; description: string } | null>(null)
  const [listQ, setListQ] = useState('')
  const debouncedListQ = useDebouncedValue(listQ.trim(), 300)
  const [page, setPage] = useState(1)
  const [categoryId, setCategoryId] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<ProductCatalogItem[]>([])
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)

  useEffect(() => {
    listCategories().then(setCategories, () => setCategories([]))
    requestAnimationFrame(() => searchRef.current?.focus())
  }, [])

  const pickProduct = useCallback(async (hit: ProductSearchResult) => {
    try {
      setSelected(await getProduct(hit.id))
    } catch {
      setLoadError('No se pudo cargar el producto.')
    }
  }, [])

  const loadList = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const response = await listProducts({
        q: debouncedListQ || undefined,
        page,
        categoryId: categoryId ? Number(categoryId) : undefined,
        lowStockOnly,
      })
      setItems(response.items)
      setTotalPages(response.totalPages)
    } catch {
      setLoadError('No se pudo cargar el listado.')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [debouncedListQ, page, categoryId, lowStockOnly])

  useEffect(() => {
    if (showList) void loadList()
  }, [showList, loadList])

  useEffect(() => {
    setPage(1)
  }, [debouncedListQ, categoryId, lowStockOnly])

  const handleUpdated = (product: ProductCatalogItem) => {
    setSelected(product)
    setItems((rows) => rows.map((r) => (r.id === product.id ? product : r)))
  }

  const addToSale = () => {
    if (!selected) return
    navigate('/', { state: { addProduct: toSearchResult(selected) } })
  }

  const handleProductCreated = async (product: ProductSearchResult) => {
    setNewProduct(null)
    await pickProduct(product)
    if (showList) void loadList()
    requestAnimationFrame(() => searchRef.current?.focus())
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Productos</h1>
        <p className="mt-1 text-slate-600">
          Escaneá o buscá un código para editarlo o darlo de alta. Stock, mínimo, precio y categoría se guardan acá.
        </p>
      </header>

      <section>
        <ProductSearch
          inputRef={searchRef}
          canCreateProduct
          onSelect={(product) => void pickProduct(product)}
          onCreateRequest={(text) => setNewProduct(newProductDraft(text))}
        />
        <p className="mt-2 text-xs text-slate-500">
          Escaneá con la pistola (foco en el buscador) · Enter en código inexistente → nuevo producto · Elegí un
          resultado para editarlo
        </p>
      </section>

      {selected && !newProduct && (
        <ProductEditPanel
          product={selected}
          onUpdated={handleUpdated}
          onClose={() => {
            setSelected(null)
            searchRef.current?.focus()
          }}
          onAddToSale={addToSale}
        />
      )}

      {newProduct && (
        <NewProductForm
          initialCode={newProduct.code}
          initialDescription={newProduct.description}
          onCreated={(p) => void handleProductCreated(p)}
          onCancel={() => {
            setNewProduct(null)
            searchRef.current?.focus()
          }}
        />
      )}

      <section>
        <button
          type="button"
          onClick={() => setShowList((v) => !v)}
          className="text-sm font-medium text-sky-700 hover:underline"
        >
          {showList ? 'Ocultar listado del catálogo' : 'Ver listado del catálogo'}
        </button>
      </section>

      {showList && (
        <>
          <FilterBar>
            <input
              type="search"
              placeholder="Filtrar listado"
              value={listQ}
              onChange={(e) => setListQ(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2"
            />
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
              Solo bajo mínimo
            </label>
          </FilterBar>

          {loadError && (
            <p role="alert" className="text-red-700">
              {loadError}
            </p>
          )}

          <h2 className="sr-only">Navegación del catálogo</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Código</th>
                  <th className="px-4 py-3 font-medium">Descripción</th>
                  <th className="px-4 py-3 font-medium">Categoría</th>
                  <th className="px-4 py-3 text-right font-medium">Stock</th>
                  <th className="px-4 py-3 text-right font-medium">Mín.</th>
                  <th className="px-4 py-3 text-right font-medium">Precio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((product) => {
                  const low = product.stock <= product.minStock
                  const isSelected = selected?.id === product.id
                  return (
                    <tr
                      key={product.id}
                      tabIndex={0}
                      onClick={() => void pickProduct(toSearchResult(product))}
                      onKeyDown={(e) => e.key === 'Enter' && void pickProduct(toSearchResult(product))}
                      className={`cursor-pointer hover:bg-sky-50 ${isSelected ? 'bg-sky-100' : ''}`}
                    >
                      <td className="px-4 py-3 font-mono">{product.code}</td>
                      <td className="px-4 py-3">{product.description}</td>
                      <td className="px-4 py-3 text-slate-600">{product.categoryName ?? '—'}</td>
                      <td className={`px-4 py-3 text-right ${low ? 'font-semibold text-amber-800' : ''}`}>
                        {formatQuantity(product.stock)}
                      </td>
                      <td className="px-4 py-3 text-right">{product.minStock}</td>
                      <td className="px-4 py-3 text-right">
                        {Number(product.salePrice) > 0 ? formatCurrency(product.salePrice) : '—'}
                      </td>
                    </tr>
                  )
                })}
                {!loading && items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No hay productos para mostrar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {loading && <p className="px-4 py-3 text-sm text-slate-500">Cargando…</p>}
          </div>

          <ListPager page={page} totalPages={totalPages} onPage={setPage} />
        </>
      )}
    </div>
  )
}

function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-4">{children}</div>
}

function ListPager({
  page,
  totalPages,
  onPage,
}: {
  page: number
  totalPages: number
  onPage: (p: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(Math.max(1, page - 1))}
        className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
      >
        Anterior
      </button>
      <span className="text-sm text-slate-600">
        Página {page} de {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
        className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
      >
        Siguiente
      </button>
    </div>
  )
}