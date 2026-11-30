import { type FormEvent, useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { parseQuantity } from '../../lib/quantity'
import type { Category } from './api'
import { listCategories, updateProduct } from './api'
import type { ProductCatalogItem } from './types'

interface ProductEditPanelProps {
  product: ProductCatalogItem
  onUpdated: (product: ProductCatalogItem) => void
  onClose: () => void
  onAddToSale?: () => void
}

export function ProductEditPanel({ product, onUpdated, onClose, onAddToSale }: ProductEditPanelProps) {
  const [categories, setCategories] = useState<Category[]>([])
  const [description, setDescription] = useState(product.description)
  const [salePrice, setSalePrice] = useState(product.salePrice)
  const [costPrice, setCostPrice] = useState(product.costPrice ?? '')
  const [stock, setStock] = useState(String(product.stock))
  const [minStock, setMinStock] = useState(String(product.minStock))
  const [categoryId, setCategoryId] = useState(product.categoryId ? String(product.categoryId) : '')
  const [active, setActive] = useState(product.active)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listCategories().then(setCategories, () => setCategories([]))
  }, [])

  useEffect(() => {
    setDescription(product.description)
    setSalePrice(product.salePrice)
    setCostPrice(product.costPrice ?? '')
    setStock(String(product.stock))
    setMinStock(String(product.minStock))
    setCategoryId(product.categoryId ? String(product.categoryId) : '')
    setActive(product.active)
    setError(null)
  }, [product])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const stockVal = parseQuantity(stock)
    const minVal = Number(minStock)
    const priceVal = Number(salePrice.replace(',', '.'))
    if (stockVal === null || stockVal < 0) {
      setError('Stock inválido.')
      return
    }
    if (!Number.isInteger(minVal) || minVal < 0) {
      setError('Mínimo inválido.')
      return
    }
    if (Number.isNaN(priceVal) || priceVal < 0) {
      setError('Precio inválido.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const next = await updateProduct(product.id, {
        description: description.trim(),
        salePrice: priceVal,
        costPrice: costPrice.trim() ? Number(costPrice.replace(',', '.')) : null,
        stock: stockVal,
        minStock: minVal,
        categoryId: categoryId ? Number(categoryId) : null,
        active,
      })
      onUpdated(next)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border-2 border-sky-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-slate-500">{product.code}</p>
          <h2 className="text-lg font-semibold">Editar producto</h2>
        </div>
        <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-800">
          Cerrar
        </button>
      </div>

      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => void onSubmit(e)}>
        <label className="sm:col-span-2 lg:col-span-3 block">
          <span className="text-sm font-medium">Descripción</span>
          <input
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Categoría</span>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          >
            <option value="">Sin categoría</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Stock</span>
          <input
            inputMode="decimal"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Mínimo</span>
          <input
            type="number"
            min={0}
            value={minStock}
            onChange={(e) => setMinStock(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Precio de venta</span>
          <input
            inputMode="decimal"
            value={salePrice}
            onChange={(e) => setSalePrice(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Costo (opcional)</span>
          <input
            inputMode="decimal"
            value={costPrice}
            onChange={(e) => setCostPrice(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span className="text-sm">Activo en ventas</span>
        </label>
        {error && (
          <p role="alert" className="sm:col-span-2 lg:col-span-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          {onAddToSale && (
            <button
              type="button"
              disabled={!product.active || product.stock < 1}
              onClick={onAddToSale}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Agregar a la venta
            </button>
          )}
        </div>
      </form>
    </div>
  )
}