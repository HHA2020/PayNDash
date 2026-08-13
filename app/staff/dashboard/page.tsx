'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'

interface OrderItemDetail {
  id: number
  dish_id: number
  quantity: number
  quantity_served: number
  item_status: string
  special_instructions: string | null
  dishes: {
    name: string
  }
}

interface ActiveOrder {
  id: number
  table_id: number
  order_status: string
  total_amount: number
  tables: {
    table_number: number
  }
  order_item: OrderItemDetail[]
}

interface DirtyTable {
  id: number
  table_number: number
  status: string
}

export default function StaffDashboard() {
  const [orders, setOrders] = useState<ActiveOrder[]>([])
  const [dirtyTables, setDirtyTables] = useState<DirtyTable[]>([])
  const [loading, setLoading] = useState<boolean>(true)

  useEffect(() => {
    fetchActiveOrders()
    fetchDirtyTables()

    const channel = supabase
      .channel('realtime:staff_dashboard_combined')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => fetchActiveOrders()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_item' },
        () => fetchActiveOrders()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        () => {
          fetchActiveOrders()
          fetchDirtyTables()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchDirtyTables = async () => {
    const { data } = await supabase
      .from('tables')
      .select('*')
      .eq('status', 'needs_cleaning')
      .order('table_number', { ascending: true })

    if (data) setDirtyTables(data as DirtyTable[])
  }

  const handleCleanTable = async (tableId: number) => {
    const { error } = await supabase
      .from('tables')
      .update({ status: 'available' })
      .eq('id', tableId)

    if (error) {
      alert('Failed to update table status.')
      console.error(error)
    } else {
      fetchDirtyTables()
      fetchActiveOrders()
    }
  }

  const fetchActiveOrders = async () => {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        table_id,
        order_status,
        total_amount,
        tables!inner(table_number),
        order_item(
          id,
          dish_id,
          quantity,
          quantity_served,
          item_status,
          special_instructions,
          dishes(name)
        )
      `)
      .eq('order_status', 'active')
      .order('id', { ascending: true })

    if (error) {
      console.error('Error loading active kitchen orders:', error.message)
    } else if (data) {
      setOrders(data as unknown as ActiveOrder[])
    }
    setLoading(false)
  }

  // Adjust quantity delivered for an individual dish line item
  const handleUpdateServedQty = async (
    itemId: number,
    currentServed: number,
    totalQty: number,
    delta: number
  ) => {
    const newServed = Math.max(0, Math.min(totalQty, (currentServed || 0) + delta))
    const isFullyServed = newServed === totalQty

    const { error } = await supabase
      .from('order_item')
      .update({
        quantity_served: newServed,
        item_status: isFullyServed ? 'completed' : 'pending',
      })
      .eq('id', itemId)

    if (error) {
      alert('Failed to update delivered quantity')
      console.error(error)
    } else {
      fetchActiveOrders()
    }
  }

  // Quick action: Mark line item fully served or reset
  const handleQuickSetServed = async (
    itemId: number,
    totalQty: number,
    currentServed: number
  ) => {
    const targetServed = currentServed === totalQty ? 0 : totalQty
    const isFullyServed = targetServed === totalQty

    const { error } = await supabase
      .from('order_item')
      .update({
        quantity_served: targetServed,
        item_status: isFullyServed ? 'completed' : 'pending',
      })
      .eq('id', itemId)

    if (error) {
      alert('Failed to update item status')
      console.error(error)
    } else {
      fetchActiveOrders()
    }
  }

  // Mark the entire table order ticket as completed / fulfilled
  const handleCompleteFullOrder = async (orderId: number) => {
    const { error } = await supabase
      .from('orders')
      .update({ order_status: 'completed' })
      .eq('id', orderId)

    if (error) {
      alert('Failed to complete order ticket')
      console.error(error)
    } else {
      fetchActiveOrders()
    }
  }

  return (
    <main className="min-h-screen bg-[#FAF8F5] pb-12">
      {/* Top Blue Header Bar */}
      <header className="bg-[#1A56DB] text-white px-6 py-4 flex justify-between items-center shadow-sm mb-6">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="text-white hover:opacity-80 transition-opacity"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div>
            <h1 className="text-xl font-bold leading-tight">Staff Dashboard</h1>
            <p className="text-xs text-blue-100 font-medium">View and manage orders</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              fetchActiveOrders()
              fetchDirtyTables()
            }}
            className="text-xs bg-white/10 hover:bg-white/20 text-white font-semibold px-3.5 py-2 rounded-xl transition-all"
          >
            🔄 Refresh
          </button>
          <span className="text-xs font-semibold bg-white/20 text-white px-4 py-2 rounded-full border border-white/20">
            Active Orders: {orders.length}
          </span>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-6">
        {/* Tables Pending Cleaning Banner */}
        {dirtyTables.length > 0 && (
          <div className="mb-6 bg-amber-50 border border-amber-200 p-4 rounded-2xl shadow-sm">
            <h3 className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-3">
              🧹 Tables Pending Cleaning ({dirtyTables.length})
            </h3>
            <div className="flex flex-wrap gap-3">
              {dirtyTables.map((t) => (
                <div
                  key={t.id}
                  className="bg-white border border-amber-200 p-3 rounded-xl flex items-center justify-between gap-4 shadow-xs"
                >
                  <span className="font-extrabold text-slate-800 text-sm">
                    Table {t.table_number}
                  </span>
                  <button
                    onClick={() => handleCleanTable(t.id)}
                    className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg transition-all"
                  >
                    ✓ Mark Cleaned
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Orders List / Grid */}
        {loading ? (
          <p className="text-center text-slate-400 py-12">Loading tickets...</p>
        ) : orders.length === 0 ? (
          /* Empty State Matches Screenshot 3 */
          <div className="bg-white p-12 text-center rounded-2xl border border-slate-100 shadow-sm max-w-4xl mx-auto mt-8">
            <p className="text-slate-500 text-base font-medium">No orders yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {orders.map((order) => {
              const allItemsDone =
                order.order_item.length > 0 &&
                order.order_item.every(
                  (item) => (item.quantity_served || 0) >= item.quantity
                )

              return (
                <div
                  key={order.id}
                  className={`bg-white rounded-2xl border shadow-sm transition-all overflow-hidden flex flex-col justify-between ${
                    allItemsDone
                      ? 'border-emerald-300 ring-2 ring-emerald-100'
                      : 'border-slate-100'
                  }`}
                >
                  {/* Card Header */}
                  <div>
                    <div className="bg-slate-50 p-4 border-b border-slate-100 flex justify-between items-center">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          Table {order.tables?.table_number ?? order.table_id}
                        </h2>
                        <span className="text-[11px] text-slate-400">
                          Ticket #{order.id}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                        ${order.total_amount?.toFixed(2)}
                      </span>
                    </div>

                    {/* Dish Line Items */}
                    <div className="p-4 space-y-3">
                      {order.order_item.map((item) => {
                        const served = item.quantity_served || 0
                        const total = item.quantity
                        const isFullyServed = served >= total
                        const isPartiallyServed = served > 0 && served < total

                        return (
                          <div
                            key={item.id}
                            className={`p-3 rounded-xl border transition-all ${
                              isFullyServed
                                ? 'bg-slate-50 border-slate-200 text-slate-400'
                                : isPartiallyServed
                                ? 'bg-amber-50 border-amber-200 text-slate-800'
                                : 'bg-slate-50/50 border-slate-100 text-slate-800'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-2">
                              <div>
                                <p
                                  className={`font-bold text-sm ${
                                    isFullyServed ? 'line-through text-slate-400' : ''
                                  }`}
                                >
                                  {item.dishes?.name || 'Dish Item'}
                                </p>
                                {item.special_instructions && (
                                  <p className="text-xs text-amber-600 font-medium mt-0.5">
                                    Note: "{item.special_instructions}"
                                  </p>
                                )}
                              </div>

                              {/* Served Status Counter */}
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-md font-bold whitespace-nowrap ${
                                  isFullyServed
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isPartiallyServed
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                Served {served}/{total}
                              </span>
                            </div>

                            {/* Granular Controls */}
                            <div className="flex justify-between items-center mt-3 pt-2 border-t border-slate-200/60">
                              <span className="text-[11px] text-slate-500">
                                Delivered Qty:
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() =>
                                    handleUpdateServedQty(
                                      item.id,
                                      served,
                                      total,
                                      -1
                                    )
                                  }
                                  disabled={served <= 0}
                                  className="w-7 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 rounded-lg text-slate-700 font-bold text-sm flex items-center justify-center border border-slate-200 shadow-xs"
                                >
                                  -
                                </button>
                                <span className="w-6 text-center text-xs font-bold text-slate-800">
                                  {served}
                                </span>
                                <button
                                  onClick={() =>
                                    handleUpdateServedQty(item.id, served, total, 1)
                                  }
                                  disabled={served >= total}
                                  className="w-7 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 rounded-lg text-slate-700 font-bold text-sm flex items-center justify-center border border-slate-200 shadow-xs"
                                >
                                  +
                                </button>
                                <button
                                  onClick={() =>
                                    handleQuickSetServed(item.id, total, served)
                                  }
                                  className={`ml-2 text-[10px] font-bold px-2 py-1 rounded-md border transition-all ${
                                    isFullyServed
                                      ? 'bg-slate-100 text-slate-500 border-slate-200'
                                      : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                                  }`}
                                >
                                  {isFullyServed ? 'Reset' : 'Serve All'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Card Footer Action */}
                  <div className="p-4 bg-slate-50 border-t border-slate-100">
                    <button
                      onClick={() => handleCompleteFullOrder(order.id)}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs transition-all shadow-xs ${
                        allItemsDone
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-white'
                      }`}
                    >
                      {allItemsDone
                        ? '✓ Clear Completed Ticket'
                        : 'Fulfill & Complete Ticket'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}