'use client'

import Link from 'next/link'

export default function PrototypeHub() {
  return (
    <main className="min-h-screen bg-[#FAF8F5] text-slate-900 flex flex-col items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 p-8 rounded-3xl shadow-sm">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            PayNDash
          </h1>
        </div>

        {/* Navigation Links */}
        <div className="space-y-3">
          {/* Customer Portal - Highlighted in Solid Black */}
          <Link
            href="/customer"
            className="block p-4 rounded-2xl bg-black hover:bg-slate-800 transition-all text-white font-semibold flex items-center justify-between shadow-sm"
          >
            <div>
              <span className="block text-sm font-bold">Customer View</span>
            </div>
            <span className="text-lg">➔</span>
          </Link>

          {/* Waiter / Kitchen Staff Dashboard */}
          <Link
            href="/staff/dashboard"
            className="block p-4 rounded-2xl bg-white hover:bg-slate-50 transition-all text-slate-900 font-semibold flex items-center justify-between border border-slate-200 shadow-2xs"
          >
            <div>
              <span className="block text-sm font-bold">Waiter / Kitchen Dashboard</span>
            </div>
            <span className="text-lg text-slate-400">➔</span>
          </Link>

          {/* Register / POS */}
          <Link
            href="/staff/register"
            className="block p-4 rounded-2xl bg-white hover:bg-slate-50 transition-all text-slate-900 font-semibold flex items-center justify-between border border-slate-200 shadow-2xs"
          >
            <div>
              <span className="block text-sm font-bold">Admin Panel &amp; Register</span>
            </div>
            <span className="text-lg text-slate-400">➔</span>
          </Link>

          {/* Admin / Inventory Management */}
          <Link
            href="/staff/inventory"
            className="block p-4 rounded-2xl bg-white hover:bg-slate-50 transition-all text-slate-900 font-semibold flex items-center justify-between border border-slate-200 shadow-2xs"
          >
            <div>
              <span className="block text-sm font-bold">Inventory Manager</span>
            </div>
            <span className="text-lg text-slate-400">➔</span>
          </Link>
        </div>
      </div>
    </main>
  )
}