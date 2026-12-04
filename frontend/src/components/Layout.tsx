import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { ServerStatus } from './ServerStatus'

const NAV_ITEMS = [
  { to: '/', label: 'Venta', adminOnly: false },
  { to: '/products', label: 'Productos', adminOnly: true },
  { to: '/stock', label: 'Stock', adminOnly: true },
  { to: '/reports', label: 'Reportes', adminOnly: true },
  { to: '/cash', label: 'Caja', adminOnly: true },
] as const

export function Layout() {
  const { user, logout } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const navItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin)

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <div className="print:hidden">
        <ServerStatus />
      </div>
      <header className="bg-slate-900 text-white print:hidden">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <span className="font-semibold">Ferretería Gastón</span>
          {navItems.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                isActive ? 'text-white' : 'text-slate-400 hover:text-white'
              }
            >
              {label}
            </NavLink>
          ))}
          <span className="ml-auto flex items-center gap-3 text-sm text-slate-300">
            <span>{user?.name}</span>
            <NavLink to="/change-password" className="text-slate-400 hover:text-white">
              Contraseña
            </NavLink>
            <button type="button" onClick={logout} className="text-slate-400 hover:text-white">
              Salir
            </button>
          </span>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
