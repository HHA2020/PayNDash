'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

// Define the Table shape based on your Supabase schema
interface TableItem {
  id: number
  table_number: number
  capacity: number
  status: 'available' | 'occupied' | 'needs_cleaning'
}

export default function EntranceSeatSelection() {
  const [tables, setTables] = useState<TableItem[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const router = useRouter()

  useEffect(() => {
    // 1. Fetch initial tables list
    fetchTables()

    // 2. Subscribe to REALTIME updates on the 'tables' table
    const channel = supabase
      .channel('realtime:tables')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tables' },
        (payload) => {
          console.log('Realtime table update:', payload)
          fetchTables() // Refresh UI instantly when any table status changes
        }
      )
      .subscribe()

    // Cleanup subscription on unmount
    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchTables = async () => {
    const { data, error } = await supabase
      .from('tables')
      .select('*')
      .order('table_number', { ascending: true })

    if (error) {
      console.error('Error fetching tables:', error)
    } else if (data) {
      setTables(data as TableItem[])
    }
    setLoading(false)
  }

  const handleSelectTable = async (table: TableItem) => {
    if (table.status !== 'available') return

    // Mark table as occupied in Supabase
    const { error } = await supabase
      .from('tables')
      .update({ status: 'occupied' })
      .eq('id', table.id)

    if (error) {
      alert('Failed to select table. Please try again.')
      console.error(error)
      return
    }

    // Redirect customer to their specific table menu page
    router.push(`/table/${table.table_number}`)
  }

  return (
    <main className="min-h-screen bg-[#FAF8F5] p-6 flex flex-col items-center justify-center">
      {/* Title Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Welcome to Our Restaurant
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Select your table to view the menu
        </p>
      </div>

      {/* Main White Canvas Card */}
      <div className="max-w-4xl w-full bg-white p-8 md:p-12 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center">
        {loading ? (
          <p className="text-center text-slate-400 py-12">Loading floor map...</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full">
            {tables.map((table) => {
              const isAvailable = table.status === 'available'

              return (
                <button
                  key={table.id}
                  onClick={() => handleSelectTable(table)}
                  disabled={!isAvailable}
                  className={`p-4 rounded-2xl flex flex-col items-center justify-center text-white transition-all shadow-sm ${
                    isAvailable
                      ? 'bg-[#FF6B00] hover:bg-[#E05E00] hover:scale-[1.02] cursor-pointer'
                      : 'bg-[#CBD5E1] text-slate-500 cursor-not-allowed opacity-80'
                  }`}
                >
                  {/* Two-person Icon SVG */}
                  <svg
                    className="w-7 h-7 mb-1 opacity-90"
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

                  <span className="text-base font-bold">
                    Table {table.table_number}
                  </span>
                  <span className="text-[11px] opacity-90 mt-0.5">
                    1-{table.capacity} seats
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Bottom Color Legend */}
      <div className="flex items-center gap-6 mt-6 text-sm font-medium text-slate-700">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-md bg-[#FF6B00] inline-block" />
          <span>Available</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-md bg-[#CBD5E1] inline-block" />
          <span>Occupied</span>
        </div>
      </div>
    </main>
  )
}