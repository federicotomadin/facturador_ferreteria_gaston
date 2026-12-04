import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { ApiError } from '../../lib/api'
import { formatCurrency, formatDateTime } from '../../lib/format'
import { createWithdrawal, fetchArqueo, type ArqueoReport } from './api'

type Tab = 'arqueo' | 'remesas'

const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Efectivo',
  DIGITAL_TRANSFER: 'Transferencia',
}

function todayArgentina(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(
    new Date(),
  )
}

export function CashPage() {
  const [tab, setTab] = useState<Tab>('arqueo')
  const [date, setDate] = useState(todayArgentina)
  const [report, setReport] = useState<ArqueoReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [beneficiaryName, setBeneficiaryName] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  const load = async (d = date) => {
    setLoading(true)
    setError(null)
    try {
      setReport(await fetchArqueo(d))
    } catch (err) {
      setReport(null)
      setError(err instanceof ApiError ? err.message : 'No se pudo cargar el arqueo.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when date changes from picker
  }, [date])

  const onWithdrawal = async (event: FormEvent) => {
    event.preventDefault()
    const value = Number(amount.replace(',', '.'))
    const name = beneficiaryName.trim()
    if (!name) {
      setFormError('Ingresá el nombre del socio o persona que retira.')
      return
    }
    if (Number.isNaN(value) || value <= 0) {
      setFormError('Ingresá un monto válido mayor a 0.')
      return
    }
    setSaving(true)
    setFormError(null)
    setFormSuccess(null)
    try {
      await createWithdrawal({ amount: value, beneficiaryName: name, note: note.trim() || undefined })
      setBeneficiaryName('')
      setAmount('')
      setNote('')
      setFormSuccess('Remesa registrada.')
      await load()
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'No se pudo registrar la remesa.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Caja</h1>
      <p className="mb-6 text-slate-600">
        Arqueo diario de ventas por forma de pago y registro de remesas (retiros de efectivo).
      </p>

      <div className="mb-6 flex flex-wrap gap-2">
        <TabButton active={tab === 'arqueo'} onClick={() => setTab('arqueo')}>
          Arqueo de caja
        </TabButton>
        <TabButton active={tab === 'remesas'} onClick={() => setTab('remesas')}>
          Remesas
        </TabButton>
      </div>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="text-sm font-medium">Fecha</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
        >
          Actualizar
        </button>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-red-700">
          {error}
        </p>
      )}
      {loading && !report && <p className="text-slate-500">Cargando…</p>}

      {report && tab === 'arqueo' && (
        <section className="space-y-6">
          <SummaryGrid report={report} />
          <Panel title="Ventas del día">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-2">Hora</th>
                  <th className="py-2 pr-2">Forma de pago</th>
                  <th className="py-2 pr-2">Vendedor</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {report.sales.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100">
                    <td className="py-2 pr-2">{formatDateTime(s.createdAt)}</td>
                    <td className="py-2 pr-2">{PAYMENT_LABEL[s.paymentMethod] ?? s.paymentMethod}</td>
                    <td className="py-2 pr-2">{s.userName ?? '—'}</td>
                    <td className="py-2 text-right font-medium">{formatCurrency(s.total)}</td>
                  </tr>
                ))}
                {report.sales.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      Sin ventas en esta fecha.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Panel>
          <Panel title="Remesas del día (afectan el efectivo esperado)">
            <WithdrawalList items={report.withdrawals} empty="Sin remesas en esta fecha." />
          </Panel>
        </section>
      )}

      {report && tab === 'remesas' && (
        <section className="grid gap-8 lg:grid-cols-[1fr_1fr]">
          <form
            onSubmit={(e) => void onWithdrawal(e)}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="mb-4 text-lg font-semibold">Registrar remesa</h2>
            <p className="mb-4 text-sm text-slate-600">
              Cuando un socio retira efectivo de la caja, registralo acá. Se descuenta del arqueo del
              día.
            </p>
            <div className="grid gap-4">
              <label className="block">
                <span className="text-sm font-medium">Socio / quien retira</span>
                <input
                  required
                  value={beneficiaryName}
                  onChange={(e) => setBeneficiaryName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Monto retirado ($)</span>
                <input
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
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
              {formError && (
                <p role="alert" className="text-sm text-red-700">
                  {formError}
                </p>
              )}
              {formSuccess && (
                <p role="status" className="text-sm text-emerald-800">
                  {formSuccess}
                </p>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {saving ? 'Guardando…' : 'Registrar remesa'}
              </button>
            </div>
          </form>
          <Panel title={`Remesas del ${report.date}`}>
            <WithdrawalList items={report.withdrawals} empty="Todavía no hay remesas este día." />
          </Panel>
        </section>
      )}
    </div>
  )
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="text-xl font-bold">{formatCurrency(value)}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  )
}

function SummaryGrid({ report }: { report: ArqueoReport }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SummaryCard
        label="Total vendido"
        value={report.totalSales}
        detail={`${report.saleCount} ventas`}
      />
      <SummaryCard
        label="En efectivo"
        value={report.cashSalesTotal}
        detail={`${report.cashSaleCount} ventas`}
      />
      <SummaryCard
        label="Transferencia digital"
        value={report.transferSalesTotal}
        detail={`${report.transferSaleCount} ventas`}
      />
      <SummaryCard
        label="Efectivo esperado en caja"
        value={report.expectedCashInDrawer}
        detail={`Remesas del día: ${formatCurrency(report.withdrawalsTotal)}`}
      />
    </div>
  )
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </div>
  )
}

function WithdrawalList({
  items,
  empty,
}: {
  items: ArqueoReport['withdrawals']
  empty: string
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">{empty}</p>
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((w) => (
        <li key={w.id} className="py-3 text-sm">
          <div className="flex justify-between gap-2 font-medium">
            <span>{w.beneficiaryName}</span>
            <span>{formatCurrency(w.amount)}</span>
          </div>
          <p className="text-slate-500">
            {formatDateTime(w.createdAt)}
            {w.userName ? ` · registró ${w.userName}` : ''}
          </p>
          {w.note && <p className="text-slate-600">{w.note}</p>}
        </li>
      ))}
    </ul>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-4 py-2 text-sm font-semibold ${
        active ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
      }`}
    >
      {children}
    </button>
  )
}