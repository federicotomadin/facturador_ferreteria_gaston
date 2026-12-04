import { formatCents, formatCurrency, formatDateTime } from '../../lib/format'
import { formatQuantity } from '../../lib/quantity'
import type { CartLine, PaymentMethod, Sale } from './types'
import { lineCents } from './useCart'

export interface SaleTicketLine {
  code: string
  description: string
  quantity: number
  unitPrice: string
  lineCents: number
}

export interface SaleTicketData {
  saleId: number
  createdAt: string
  paymentMethod: PaymentMethod
  total: string
  lines: SaleTicketLine[]
}

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Efectivo',
  DIGITAL_TRANSFER: 'Transferencia digital',
}

export function buildSaleTicket(lines: CartLine[], sale: Sale): SaleTicketData {
  return {
    saleId: sale.id,
    createdAt: sale.createdAt,
    paymentMethod: sale.paymentMethod,
    total: sale.total,
    lines: lines.map(({ product, quantity }) => ({
      code: product.code,
      description: product.description,
      quantity,
      unitPrice: product.salePrice,
      lineCents: lineCents({ product, quantity }),
    })),
  }
}

export function printSaleTicket() {
  window.print()
}

export function SaleTicket({ ticket }: { ticket: SaleTicketData }) {
  return (
    <article className="sale-ticket-sheet mx-auto bg-white p-1 text-black">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-base font-bold leading-tight">Ferretería Gastón</p>
        <p className="mt-1 text-xs">Ticket de venta #{ticket.saleId}</p>
        <p className="text-xs">{formatDateTime(ticket.createdAt)}</p>
      </header>

      <ul className="my-2 space-y-2 text-xs leading-snug">
        {ticket.lines.map((line) => {
          const hasPrice = line.lineCents > 0
          return (
            <li key={`${line.code}-${line.description}`} className="border-b border-dotted border-black/30 pb-2">
              <p className="font-medium">{line.description}</p>
              <p className="text-[10px] text-black/80">{line.code}</p>
              <div className="mt-1 flex justify-between gap-2 tabular-nums">
                <span>
                  {formatQuantity(line.quantity)} ×{' '}
                  {hasPrice ? formatCurrency(line.unitPrice) : '—'}
                </span>
                <span>{hasPrice ? formatCents(line.lineCents) : '—'}</span>
              </div>
            </li>
          )
        })}
      </ul>

      <footer className="border-t border-dashed border-black pt-2 text-xs">
        <TicketRow label="Forma de pago" value={PAYMENT_LABEL[ticket.paymentMethod]} />
        <TicketRow label="Total de referencia" value={formatCurrency(ticket.total)} strong />
        <p className="mt-3 text-center text-[10px] leading-tight text-black/80">
          Total de referencia — sin validez fiscal.
          <br />
          No es factura ni comprobante AFIP.
        </p>
      </footer>
    </article>
  )
}

function TicketRow({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className={`flex justify-between gap-2 tabular-nums ${strong ? 'mt-1 text-sm font-bold' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}