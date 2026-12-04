import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { formatDateTime } from '../../lib/format'
import { formatQuantity } from '../../lib/quantity'
import { searchProducts } from '../sales/api'
import type { ProductSearchResult } from '../sales/types'
import {
  createStockMovement,
  listLowStock,
  listMovements,
  type LowStockProduct,
  type StockMovement,
} from './api'

const MOVEMENT_LABEL: Record<string, string> = {
  ENTRY: 'Ingreso',
  ADJUSTMENT: 'Ajuste',
  SALE: 'Venta',
  INITIAL: 'Carga inicial',
  RETURN: 'Devolución',
}

export function StockPage() {
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([])
  const [selected, setSelected] = useState<{ id: number; code: string; description: string; stock: number } | null>(
    null,
  )
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [movementPage, setMovementPage] = useState(1)
  const [movementPages, setMovementPages] = useState(1)

  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<ProductSearchResult[]>([])
  const [movementType, setMovementType] = useState<'ENTRY' | 'ADJUSTMENT'>('ENTRY')
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const refreshLowStock = useCallback(() => {
    void listLowStock().then(setLowStock, () => setLowStock([]))
  }, [])

  const loadMovements = useCallback(async (productId: number, page = 1) => {
    const data = await listMovements(productId, page)
    setMovements(data.items)
    setMovementPage(data.page)
    setMovementPages(data.totalPages)
  }, [])

  useEffect(() => {
    refreshLowStock()
  }, [refreshLowStock])

  useEffect(() => {
    if (!selected) {
      setMovements([])
      return
    }
    void loadMovements(selected.id)
  }, [selected, loadMovements])

  useEffect(() => {
    const text = query.trim()
    if (text.length < 2) {
      setHits([])
      return
    }
    const timer = setTimeout(() => {
      void searchProducts(text).then(setHits, () => setHits([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  const pickProduct = (product: ProductSearchResult) => {
    setSelected({
      id: product.id,
      code: product.code,
      description: product.description,
      stock: product.stock,
    })
    setQuery('')
    setHits([])
    setSuccess(null)
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!selected) {
      setFormError('Elegí un producto.')
      return
    }
    const qty = Number(quantity.replace(',', '.'))
    if (Number.isNaN(qty) || (movementType === 'ENTRY' && qty <= 0) || (movementType === 'ADJUSTMENT' && qty === 0)) {
      setFormError(
        movementType === 'ENTRY' ? 'Ingresá una cantidad positiva.' : 'Ingresá un ajuste distinto de cero.',
      )
      return
    }
    setSubmitting(true)
    setFormError(null)
    setSuccess(null)
    try {
      const result = await createStockMovement({
        productId: selected.id,
        type: movementType,
        quantity: qty,
        note: note.trim() || undefined,
      })
      setSelected({
        id: result.product.id,
        code: result.product.code,
        description: result.product.description,
        stock: result.product.stock,
      })
      setQuantity('')
      setNote('')
      setSuccess('Movimiento registrado.')
      refreshLowStock()
      await loadMovements(selected.id)
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'No se pudo registrar el movimiento.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
      <section className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold">Stock</h1>
          <p className="mt-1 text-slate-600">Ingresos de mercadería, ajustes e historial.</p>
        </header>

        <form className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={(e) => void onSubmit(e)}>
          <h2 className="font-semibold">Registrar movimiento</h2>
          <label className="block">
            <span className="text-sm font-medium">Producto</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por código o nombre"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {hits.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-slate-200">
              {hits.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="flex w-full gap-3 px-3 py-2 text-left hover:bg-sky-50"
                    onClick={() => pickProduct(p)}
                  >
                    <span className="w-16 font-mono text-xs text-slate-500">{p.code}</span>
                    <span className="flex-1 text-sm">{p.description}</span>
                    <span className="text-sm text-slate-600">{formatQuantity(p.stock)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selected && (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-mono text-slate-600">{selected.code}</span> — {selected.description} · Stock{' '}
              {formatQuantity(selected.stock)}
            </p>
          )}
          <label className="block">
            <span className="text-sm font-medium">Tipo</span>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as 'ENTRY' | 'ADJUSTMENT')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="ENTRY">Ingreso (reposición)</option>
              <option value="ADJUSTMENT">Ajuste (+ o −)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium">Cantidad</span>
            <input
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              placeholder={movementType === 'ADJUSTMENT' ? 'Ej: -2 o 5' : 'Ej: 10'}
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Nota (opcional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {formError && <p className="text-sm text-red-700">{formError}</p>}
          {success && <p className="text-sm text-emerald-800">{success}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {submitting ? 'Guardando…' : 'Confirmar'}
          </button>
        </form>

        <section>
          <h2 className="mb-2 font-semibold">Por debajo del mínimo</h2>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {lowStock.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() =>
                    setSelected({ id: p.id, code: p.code, description: p.description, stock: p.stock })
                  }
                  className="flex w-full gap-3 px-4 py-3 text-left hover:bg-amber-50"
                >
                  <span className="font-mono text-xs text-slate-500">{p.code}</span>
                  <span className="flex-1 text-sm">{p.description}</span>
                  <span className="text-sm font-medium text-amber-900">
                    {formatQuantity(p.stock)} / mín. {p.minStock}
                  </span>
                </button>
              </li>
            ))}
            {lowStock.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-slate-500">Nada por reponer según el mínimo.</li>
            )}
          </ul>
        </section>
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Historial</h2>
        {!selected && <p className="text-sm text-slate-600">Elegí un producto para ver sus movimientos.</p>}
        {selected && (
          <>
            <p className="mb-3 text-sm text-slate-600">
              {selected.description} <span className="font-mono text-slate-500">({selected.code})</span>
            </p>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {movements.map((m) => (
                <li key={m.id} className="px-4 py-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{MOVEMENT_LABEL[m.type] ?? m.type}</span>
                    <span className="text-slate-500">{formatDateTime(m.createdAt)}</span>
                  </div>
                  <p className="text-slate-700">
                    {m.quantity > 0 ? '+' : ''}
                    {formatQuantity(m.quantity)} → quedan {formatQuantity(m.stockAfter)}
                    {m.userName ? ` · ${m.userName}` : ''}
                  </p>
                  {m.remitoNumber && (
                    <p className="text-slate-600">
                      Remito {m.remitoNumber}
                      {m.supplierName ? ` · ${m.supplierName}` : ''}
                    </p>
                  )}
                  {m.note && <p className="text-slate-500">{m.note}</p>}
                </li>
              ))}
              {movements.length === 0 && (
                <li className="px-4 py-6 text-center text-slate-500">Sin movimientos.</li>
              )}
            </ul>
            {movementPages > 1 && (
              <div className="mt-3 flex items-center justify-between text-sm">
                <button
                  type="button"
                  disabled={movementPage <= 1}
                  onClick={() => void loadMovements(selected.id, movementPage - 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Anterior
                </button>
                <span>
                  {movementPage} / {movementPages}
                </span>
                <button
                  type="button"
                  disabled={movementPage >= movementPages}
                  onClick={() => void loadMovements(selected.id, movementPage + 1)}
                  className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                >
                  Siguiente
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}