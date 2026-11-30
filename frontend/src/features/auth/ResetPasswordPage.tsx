import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError } from '../../lib/api'
import { resetPassword } from './api'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await resetPassword(token, password)
      setDone(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo restablecer la contraseña.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!token) {
    return (
      <AuthCard>
        <p className="text-red-800">El enlace no es válido. Pedí uno nuevo desde «Olvidé mi contraseña».</p>
        <Link to="/forgot-password" className="mt-4 inline-block text-sky-700 hover:underline">
          Solicitar enlace
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <h1 className="text-2xl font-semibold">Nueva contraseña</h1>
      {done ? (
        <p className="mt-4 text-slate-700">
          Contraseña actualizada.{' '}
          <Link to="/login" className="text-sky-700 hover:underline">
            Ingresar
          </Link>
        </p>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <label className="block">
            <span className="text-sm font-medium">Contraseña nueva</span>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Repetir contraseña</span>
            <input
              type="password"
              required
              minLength={4}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {error && <p className="text-sm text-red-800">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-sky-600 py-2.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
          >
            Guardar
          </button>
        </form>
      )}
    </AuthCard>
  )
}

function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">{children}</div>
    </div>
  )
}