'use client'

import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

interface PageProps {
  params: Promise<{ tableId: string }>
}

interface Dish {
  id: number
  name: string
  price: number
  is_out_of_stock: boolean
  category_id: number
  description?: string
}

interface Category {
  id: number
  name: string
}

interface CartItem {
  dish: Dish
  quantity: number
  specialInstructions: string
}

export default function TableMenuPage({ params }: PageProps) {
  const resolvedParams = use(params)
  const tableIdNumber = parseInt(resolvedParams.tableId, 10) || 1
  const router = useRouter()

  const [categories, setCategories] = useState<Category[]>([])
  const [dishes, setDishes] = useState<Dish[]>([])
  const [cart, setCart] = useState<Record<number, CartItem>>({})
  const [loading, setLoading] = useState<boolean>(true)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [activeCategory, setActiveCategory] = useState<number | null>(null)

  useEffect(() => {
    fetchMenuData()
  }, [])

  const fetchMenuData = async () => {
    // 1. Fetch categories
    const { data: catData } = await supabase
      .from('menu_categories')
      .select('*')
      .order('id', { ascending: true })

    // 2. Fetch dishes that are in stock
    const { data: dishData, error } = await supabase
      .from('dishes')
      .select('*')
      .eq('is_out_of_stock', false)
      .order('name', { ascending: true })

    if (error) {
      console.error('Error fetching dishes:', error.message)
    }

    if (catData && catData.length > 0) {
      setCategories(catData)
      setActiveCategory(catData[0].id)
    }

    if (dishData) {
      setDishes(dishData as Dish[])
    }

    setLoading(false)
  }

  // Cart operations
  const updateQuantity = (dish: Dish, delta: number) => {
    setCart((prevCart) => {
      const currentQty = prevCart[dish.id]?.quantity || 0
      const newQty = currentQty + delta

      if (newQty <= 0) {
        const updated = { ...prevCart }
        delete updated[dish.id]
        return updated
      }

      return {
        ...prevCart,
        [dish.id]: {
          dish,
          quantity: newQty,
          specialInstructions: prevCart[dish.id]?.specialInstructions || '',
        },
      }
    })
  }

  const updateInstructions = (dishId: number, text: string) => {
    setCart((prev) => {
      if (!prev[dishId]) return prev
      return {
        ...prev,
        [dishId]: {
          ...prev[dishId],
          specialInstructions: text,
        },
      }
    })
  }

  // Calculate totals
  const cartItemsArray = Object.values(cart)
  const totalItemCount = cartItemsArray.reduce((acc, item) => acc + item.quantity, 0)
  const totalCost = cartItemsArray.reduce(
    (acc, item) => acc + item.dish.price * item.quantity,
    0
  )

  // Submit Order to Supabase
  const handleConfirmOrder = async () => {
    if (cartItemsArray.length === 0) return
    setSubmitting(true)

    try {
      // 1. Fetch internal table primary key ID matching table_number
      const { data: tableData, error: tableErr } = await supabase
        .from('tables')
        .select('id')
        .eq('table_number', tableIdNumber)
        .single()

      if (tableErr || !tableData) {
        alert('Could not verify table session.')
        setSubmitting(false)
        return
      }

      // 2. Create customer record
      const { data: customerData, error: custErr } = await supabase
        .from('customer')
        .insert([{ party_size: 1 }])
        .select('id')
        .single()

      if (custErr || !customerData) {
        throw new Error('Failed to register customer session.')
      }

      // 3. Create active Order record
      const { data: orderData, error: orderErr } = await supabase
        .from('orders')
        .insert([
          {
            table_id: tableData.id,
            customer_id: customerData.id,
            order_status: 'active',
            payment_status: false,
            total_amount: totalCost,
          },
        ])
        .select('id')
        .single()

      if (orderErr || !orderData) {
        throw new Error('Failed to create order record.')
      }

      // 4. Create Order_Item line items
      const orderItemsToInsert = cartItemsArray.map((item) => ({
        order_id: orderData.id,
        dish_id: item.dish.id,
        quantity: item.quantity,
        item_status: 'pending',
        special_instructions: item.specialInstructions || null,
      }))

      const { error: itemsErr } = await supabase
        .from('order_item')
        .insert(orderItemsToInsert)

      if (itemsErr) {
        throw new Error('Failed to attach items to order.')
      }

      alert('Order sent to kitchen successfully!')
      setCart({})
    } catch (err: any) {
      console.error(err)
      alert(err.message || 'Error submitting order.')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredDishes = activeCategory
    ? dishes.filter((d) => d.category_id === activeCategory)
    : dishes

  return (
    <main className="min-h-screen bg-[#FAF8F5] pb-32">
      {/* Top Orange Navigation Bar */}
      <header className="bg-[#FF6B00] text-white px-6 py-4 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-4">
          <Link
            href="/customer"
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
            <h1 className="text-xl font-bold leading-tight">Table {tableIdNumber}</h1>
            <p className="text-xs text-orange-100 font-medium">Digital Menu</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => alert('Waiter notified!')}
            className="bg-white text-slate-800 hover:bg-slate-100 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1.5 shadow-sm transition-all"
          >
            🔔 <span>Call Waiter</span>
          </button>
          <button
            onClick={() => alert('Proceeding to payment...')}
            className="bg-white text-slate-800 hover:bg-slate-100 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1.5 shadow-sm transition-all"
          >
            💳 <span>Pay</span>
          </button>
          <button
            onClick={() => {
              const el = document.getElementById('checkout-bar')
              el?.scrollIntoView({ behavior: 'smooth' })
            }}
            className="bg-white text-slate-800 hover:bg-slate-100 text-xs font-semibold px-3.5 py-2 rounded-full flex items-center gap-1.5 shadow-sm transition-all"
          >
            🛒 <span>Cart ({totalItemCount})</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-6xl mx-auto px-6 pt-6">
        {/* Category Pills */}
        {categories.length > 0 && (
          <div className="flex overflow-x-auto gap-2.5 pb-4 no-scrollbar">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  activeCategory === cat.id
                    ? 'bg-[#FF6B00] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* Menu Items 3-Column Grid */}
        {loading ? (
          <p className="text-center text-slate-400 py-12">Loading dishes...</p>
        ) : filteredDishes.length === 0 ? (
          <div className="text-center text-slate-400 py-12 bg-white rounded-2xl border border-slate-100">
            <p className="text-sm font-medium">No dishes available in this category.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-2">
            {filteredDishes.map((dish) => {
              const qtyInCart = cart[dish.id]?.quantity || 0

              return (
                <div
                  key={dish.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden flex flex-col justify-between transition-all hover:shadow-md"
                >
                  <div>
                    {/* Food Image Placeholder Box */}
                    <div className="w-full h-44 bg-slate-100 flex items-center justify-center text-slate-300 relative">
                      <svg
                        className="w-12 h-12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
                        />
                      </svg>
                    </div>

                    {/* Dish Info */}
                    <div className="p-4">
                      <h3 className="font-bold text-slate-900 text-base">{dish.name}</h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {dish.description || 'Freshly prepared with premium ingredients.'}
                      </p>
                    </div>
                  </div>

                  {/* Price & Add Actions */}
                  <div className="p-4 pt-0">
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-extrabold text-[#FF6B00]">
                        ${dish.price.toFixed(2)}
                      </span>

                      {qtyInCart === 0 ? (
                        <button
                          onClick={() => updateQuantity(dish, 1)}
                          className="bg-[#FF6B00] hover:bg-[#E05E00] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm"
                        >
                          Add to Cart
                        </button>
                      ) : (
                        <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
                          <button
                            onClick={() => updateQuantity(dish, -1)}
                            className="w-7 h-7 bg-white rounded-lg flex items-center justify-center font-bold text-slate-700 shadow-xs hover:bg-slate-200 text-sm"
                          >
                            -
                          </button>
                          <span className="w-8 text-center text-xs font-bold text-slate-900">
                            {qtyInCart}
                          </span>
                          <button
                            onClick={() => updateQuantity(dish, 1)}
                            className="w-7 h-7 bg-[#FF6B00] text-white rounded-lg flex items-center justify-center font-bold shadow-xs hover:bg-[#E05E00] text-sm"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Special Instructions Input */}
                    {qtyInCart > 0 && (
                      <input
                        type="text"
                        placeholder="Add special comments (e.g. no onions)..."
                        value={cart[dish.id]?.specialInstructions || ''}
                        onChange={(e) => updateInstructions(dish.id, e.target.value)}
                        className="w-full text-xs p-2.5 mt-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#FF6B00]"
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Floating Checkout Bar */}
      {totalItemCount > 0 && (
        <div
          id="checkout-bar"
          className="fixed bottom-0 left-0 right-0 p-4 bg-white/90 backdrop-blur-md border-t border-slate-200 shadow-xl flex justify-center z-50"
        >
          <div className="max-w-2xl w-full flex items-center justify-between bg-slate-900 text-white p-4 rounded-2xl shadow-2xl">
            <div>
              <p className="text-xs text-slate-400">
                {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'} selected
              </p>
              <p className="text-xl font-black text-emerald-400">
                Total: ${totalCost.toFixed(2)}
              </p>
            </div>
            <button
              onClick={handleConfirmOrder}
              disabled={submitting}
              className="bg-[#FF6B00] hover:bg-[#E05E00] disabled:bg-slate-700 text-white font-extrabold px-6 py-3 rounded-xl text-sm transition-all shadow-md"
            >
              {submitting ? 'Sending...' : 'Confirm & Place Order ➔'}
            </button>
          </div>
        </div>
      )}
    </main>
  )
}