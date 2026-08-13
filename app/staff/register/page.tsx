'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabaseClient'

interface Table {
  id: number
  table_number: number
  capacity: number
  status: 'available' | 'occupied' | 'needs_cleaning' | 'reserved'
}

interface OrderItemDetail {
  id: number
  quantity: number
  dishes: {
    name: string
    price: number
  }
}

interface TableOrder {
  id: number
  table_id: number
  order_status: string
  payment_status: boolean
  total_amount: number
  tables: {
    table_number: number
  }
  order_item: OrderItemDetail[]
}

export default function RegisterStaffPage() {
  const [tables, setTables] = useState<Table[]>([])
  const [orders, setOrders] = useState<TableOrder[]>([])
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [processingId, setProcessingId] = useState<number | null>(null)

  useEffect(() => {
    fetchRegisterData()

    // Realtime listeners for table status and active order changes
    const channel = supabase
      .channel('realtime:register_terminal')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        () => fetchRegisterData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => fetchRegisterData()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchRegisterData = async () => {
    // 1. Fetch tables
    const { data: tableData } = await supabase
      .from('tables')
      .select('*')
      .order('table_number', { ascending: true })

    // 2. Fetch active orders with billing details
    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .select(`
        id,
        table_id,
        order_status,
        payment_status,
        total_amount,
        tables!inner(table_number),
        order_item(
          id,
          quantity,
          dishes(name, price)
        )
      `)
      .eq('payment_status', false)
      .order('id', { ascending: true })

    if (orderErr) {
      console.error('Error loading orders:', orderErr.message)
    }

    if (tableData) {
      setTables(tableData as Table[])
      if (selectedTableId === null && tableData.length > 0) {
        setSelectedTableId(tableData[0].id)
      }
    }
    if (orderData) setOrders(orderData as unknown as TableOrder[])
    setLoading(false)
  }

  // Handle customer payment settlement & queuing table for cleaning
  const handleMarkPaidAndClearTable = async (order: TableOrder) => {
    setProcessingId(order.id)

    try {
      // 1. Mark order as paid and completed
      const { error: orderErr } = await supabase
        .from('orders')
        .update({
          payment_status: true,
          order_status: 'completed',
        })
        .eq('id', order.id)

      if (orderErr) throw orderErr

      // 2. Queue table for cleaning (hand off to kitchen/waitstaff)
      const { error: tableErr } = await supabase
        .from('tables')
        .update({ status: 'needs_cleaning' })
        .eq('id', order.table_id)

      if (tableErr) throw tableErr

      fetchRegisterData()
    } catch (err: any) {
      alert('Error clearing table payment: ' + err.message)
      console.error(err)
    } finally {
      setProcessingId(null)
    }
  }

  // Quick manual table overrides
  const handleUpdateTableStatus = async (tableId: number, newStatus: string) => {
    const { error } = await supabase
      .from('tables')
      .update({ status: newStatus })
      .eq('id', tableId)

    if (error) {
      alert('Failed to update table status')
    } else {
      fetchRegisterData()
    }
  }

  const selectedTable = tables.find((t) => t.id === selectedTableId)
  const selectedTableOrders = orders.filter((o) => o.table_id === selectedTableId)

  return (
    <main className="min-h-screen bg-[#FAF8F5] pb-12">
      {/* Top Purple Header Bar */}
      <header className="bg-[#8B5CF6] text-white px-6 py-4 flex justify-between items-center shadow-sm mb-6">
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
            <h1 className="text-xl font-bold leading-tight">Admin Panel</h1>
            <p className="text-xs text-purple-100 font-medium">Manage tables and orders</p>
          </div>
        </div>

        <button
          onClick={fetchRegisterData}
          className="text-xs bg-white/10 hover:bg-white/20 text-white font-semibold px-3.5 py-2 rounded-xl transition-all"
        >
          🔄 Refresh
        </button>
      </header>

      {/* Split Pane Layout */}
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Sidebar: Table Management List */}
        <aside className="md:col-span-4 space-y-3">
          <h2 className="text-base font-bold text-slate-900 mb-2">Table Management</h2>

          {loading ? (
            <p className="text-slate-400 text-sm py-4">Loading tables...</p>
          ) : (
            tables.map((table) => {
              const isSelected = selectedTableId === table.id
              const activeOrdersCount = orders.filter((o) => o.table_id === table.id).length

              return (
                <div
                  key={table.id}
                  onClick={() => setSelectedTableId(table.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex justify-between items-center ${
                    isSelected
                      ? 'bg-purple-50/60 border-[#8B5CF6] ring-2 ring-purple-100 shadow-xs'
                      : 'bg-white border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <svg
                      className={`w-5 h-5 ${isSelected ? 'text-[#8B5CF6]' : 'text-slate-400'}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
                      />
                    </svg>
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        Table {table.table_number}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Capacity: 1-{table.capacity} seats
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Active Orders: {activeOrdersCount}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize ${
                      table.status === 'available'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : table.status === 'occupied'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {table.status.replace('_', ' ')}
                  </span>
                </div>
              )
            })
          )}
        </aside>

        {/* Right Pane: Selected Table Detail & Orders */}
        <section className="md:col-span-8">
          {!selectedTable ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-slate-100 shadow-sm">
              <p className="text-slate-400 text-sm">Select a table to view and manage orders</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              {/* Header Details */}
              <div className="flex justify-between items-center pb-4 mb-6 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Table {selectedTable.table_number} Orders
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Status:{' '}
                    <span className="font-semibold capitalize">
                      {selectedTable.status.replace('_', ' ')}
                    </span>
                  </p>
                </div>

                {/* Status Controls */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleUpdateTableStatus(selectedTable.id, 'available')}
                    disabled={selectedTable.status === 'available'}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all ${
                      selectedTable.status === 'available'
                        ? 'bg-emerald-600 text-white border-emerald-600 opacity-60'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    Available
                  </button>
                  <button
                    onClick={() => handleUpdateTableStatus(selectedTable.id, 'occupied')}
                    disabled={selectedTable.status === 'occupied'}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all ${
                      selectedTable.status === 'occupied'
                        ? 'bg-rose-600 text-white border-rose-600 opacity-60'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50'
                    }`}
                  >
                    Occupied
                  </button>
                </div>
              </div>

              {/* Order Content */}
              {selectedTableOrders.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-slate-400 text-sm font-medium">No orders for this table</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {selectedTableOrders.map((order) => (
                    <div
                      key={order.id}
                      className="border border-slate-100 rounded-xl bg-slate-50/50 p-4"
                    >
                      <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200/60">
                        <span className="text-xs font-bold text-slate-500">
                          Ticket #{order.id}
                        </span>
                        <span className="text-xs font-extrabold text-[#8B5CF6] bg-purple-50 px-2.5 py-0.5 rounded-md border border-purple-100">
                          Unpaid
                        </span>
                      </div>

                      {/* Line Items */}
                      <div className="space-y-2 mb-4">
                        {order.order_item?.map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between items-center text-xs p-2 bg-white rounded-lg border border-slate-100"
                          >
                            <span className="text-slate-800 font-medium">
                              <span className="text-[#8B5CF6] font-bold mr-2">
                                {item.quantity}x
                              </span>
                              {item.dishes?.name}
                            </span>
                            <span className="text-slate-500 font-semibold">
                              ${((item.dishes?.price || 0) * item.quantity).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Total & Settlement */}
                      <div className="flex justify-between items-center pt-2 border-t border-slate-200/60">
                        <div>
                          <span className="text-[11px] text-slate-400 uppercase font-bold block">
                            Total Due
                          </span>
                          <span className="text-xl font-extrabold text-emerald-600">
                            ${order.total_amount?.toFixed(2)}
                          </span>
                        </div>

                        <button
                          onClick={() => handleMarkPaidAndClearTable(order)}
                          disabled={processingId === order.id}
                          className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-400 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm"
                        >
                          {processingId === order.id
                            ? 'Processing...'
                            : '💳 Mark Paid & Send to Cleaning ➔'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}