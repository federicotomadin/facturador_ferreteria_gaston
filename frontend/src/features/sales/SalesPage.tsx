import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ApiError } from '../../lib/api'
import { formatQuantity } from '../../lib/quantity'
import { NewProductForm } from '../products/NewProductForm'
import { Cart } from './Cart'
import { ProductSearch } from './ProductSearch'
import { createSale } from './api'
import { buildSaleTicket, printSaleTicket, SaleTicket, type SaleTicketData } from './SaleTicket'
import { checkStock, hasBlockingLine } from './stock-check'
import type { PaymentMethod, ProductSearchResult, Sale } from './types'
import { useCart } from './useCart'

type Notice =
  | { kind: 'error'; text: string }
  | { kind: 'info'; text: string }
  | { kind: 'success'; sale: Sale; ticket: SaleTicketData }

// A scanned code has no spaces and contains digits; anything else is taken as a product name
function newProductDraft(text: string) {
  const looksLikeCode = !/\s/.test(text) && /\d/.test(text)
  return looksLikeCode
    ? { code: text.replace(/^\*+|\*+$/g, ''), description: '' }
    : { code: '', description: text }
}

function saleErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return 'Stock insuficiente para la cantidad ingresada en uno de los productos (pudo cambiar desde que lo agregaste). Volvé a escanearlo para ver el stock actual.'
  }
  if (error instanceof ApiError && error.status === 400) {
    return 'Algún producto de la cesta ya no está disponible. Quitalo y volvé a intentar.'
  }
  return 'No se pudo registrar la venta. Revisá la conexión e intentá de nuevo; la cesta se mantiene.'
}

export function SalesPage() {
  const { user } = useAuth()
  const canCreateProduct = user?.role === 'ADMIN'
  const location = useLocation()
  const navigate = useNavigate()
  const cart = useCart()
  const searchRef = useRef<HTMLInputElement>(null)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [newProduct, setNewProduct] = useState<{ code: string; description: string } | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH')
  const [printTicket, setPrintTicket] = useState<SaleTicketData | null>(null)

  const focusSearch = () => requestAnimationFrame(() => searchRef.current?.focus())

  const closeNewProduct = useCallback(() => {
    setNewProduct(null)
    focusSearch()
  }, [])

  const handleProductCreated = (product: ProductSearchResult) => {
    closeNewProduct()
    if (product.stock >= 1) {
      addProduct(product)
      setNotice({ kind: 'info', text: `Producto «${product.description}» creado y agregado a la cesta.` })
    } else {
      setNotice({
        kind: 'info',
        text: `Producto «${product.description}» creado. No se agregó a la cesta porque no tiene stock suficiente.`,
      })
    }
  }

  const addProduct = useCallback(
    (product: ProductSearchResult) => {
      const check = checkStock(product, cart.quantityInCart(product.id) + 1)
      if (check.level === 'error') {
        setNotice({ kind: 'error', text: `${product.description}: ${check.message}` })
        return
      }
      setNotice(null)
      cart.addOne(product)
    },
    [cart],
  )

  useEffect(() => {
    const state = location.state as { addProduct?: ProductSearchResult } | null
    if (!state?.addProduct) return
    addProduct(state.addProduct)
    setNotice({ kind: 'info', text: `«${state.addProduct.description}» agregado desde Productos.` })
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.pathname, location.state, addProduct, navigate])

  const confirmSale = useCallback(async () => {
    if (!cart.lines.length || hasBlockingLine(cart.lines) || submitting) return
    setSubmitting(true)
    setNotice(null)
    try {
      const lines = cart.lines
      const sale = await createSale(lines, paymentMethod)
      const ticket = buildSaleTicket(lines, sale)
      cart.clear()
      setPaymentMethod('CASH')
      setPrintTicket(ticket)
      setNotice({ kind: 'success', sale, ticket })
    } catch (error) {
      setNotice({ kind: 'error', text: saleErrorMessage(error) })
    } finally {
      setSubmitting(false)
      searchRef.current?.focus()
    }
  }, [cart, paymentMethod, submitting])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (newProduct) return
      if (event.key === 'F2') {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'F9') {
        event.preventDefault()
        void confirmSale()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmSale, newProduct])

  useEffect(() => {
    if (!printTicket) return
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        printSaleTicket()
        setPrintTicket(null)
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [printTicket])

  return (
    <>
    <div className="grid gap-6 print:hidden lg:grid-cols-[1fr_400px]">
      <section>
        <h1 className="mb-3 text-2xl font-semibold">Venta</h1>
        <ProductSearch
          inputRef={searchRef}
          onSelect={addProduct}
          canCreateProduct={canCreateProduct}
          onCreateRequest={(text) => setNewProduct(newProductDraft(text))}
        />
        <p className="mt-3 text-xs text-slate-500">
          Atajos: F2 buscar · ↑ ↓ elegir · Enter agregar · Esc limpiar · F9 confirmar venta
        </p>
        {notice && <SaleNotice notice={notice} onDismiss={() => setNotice(null)} />}
      </section>
      <Cart
        lines={cart.lines}
        totalCents={cart.totalCents}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
        submitting={submitting}
        onQuantityChange={cart.setQuantity}
        onRemove={cart.remove}
        onClear={cart.clear}
        onConfirm={() => void confirmSale()}
      />
      {newProduct && (
        <NewProductForm
          initialCode={newProduct.code}
          initialDescription={newProduct.description}
          onCreated={handleProductCreated}
          onCancel={closeNewProduct}
        />
      )}
    </div>
    {notice?.kind === 'success' && (
      <div className="hidden print:block">
        <SaleTicket ticket={notice.ticket} />
      </div>
    )}
    </>
  )
}

function SaleNotice({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  if (notice.kind === 'error') {
    return (
      <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-800">
        {notice.text}
      </div>
    )
  }
  if (notice.kind === 'info') {
    return (
      <div role="status" className="mt-4 flex items-start justify-between gap-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sky-900">
        <p>{notice.text}</p>
        <button type="button" onClick={onDismiss} aria-label="Cerrar aviso" className="text-sky-700">
          ✕
        </button>
      </div>
    )
  }

  const productCount = notice.sale.items.length
  const toRestock = notice.sale.items.filter((i) => i.stockAfter <= i.minStock)
  return (
    <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <p className="font-medium text-emerald-800">
          Venta registrada: se descontó el stock de {productCount}{' '}
          {productCount === 1 ? 'producto' : 'productos'}.
        </p>
        <button type="button" onClick={onDismiss} aria-label="Cerrar aviso" className="text-emerald-700">
          ✕
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => printSaleTicket()}
          className="rounded-lg border border-emerald-800 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
        >
          Imprimir ticket
        </button>
      </div>
      {toRestock.length > 0 && (
        <div className="mt-2 text-sm text-amber-800">
          <p className="font-medium">Quedaron en el mínimo o por debajo, hay que reponer:</p>
          <ul className="mt-1 list-disc pl-5">
            {toRestock.map((item) => (
              <li key={item.productId}>
                {item.description}: quedan {formatQuantity(item.stockAfter)} (mínimo {item.minStock})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
