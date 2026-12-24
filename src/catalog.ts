export const departments = ['Men', 'Women', 'Kids', 'New Arrivals', 'Sale'] as const
export type Department = (typeof departments)[number] | 'Home'
export type Category = string
type Audience = 'Men' | 'Women' | 'Kids'

export type Product = {
  id: number
  name: string
  category: Category
  color: string
  price: number
  originalPrice?: number
  isNew?: boolean
  audience: Audience[]
  sizes: number[]
  image: string
  images?: string[]
  description: string
}

export function collection(department: Department, products: Product[], demo: boolean) {
  if (department === 'Home') return products
  if (department === 'Sale') return products.filter((p) => p.originalPrice)
  if (department === 'New Arrivals') return products.filter((p) => p.isNew)
  const list = products.filter((p) => p.audience.includes(department))
  if (!demo) return list
  const featured = department === 'Women' ? 14 : department === 'Kids' ? 16 : 1
  return list.sort((a, b) => Number(b.id === featured) - Number(a.id === featured))
}

export const priceLabel = (amount: number) => 'NPR ' + amount.toLocaleString('en-US')
export type BagItem = { id: number; size: number; quantity: number }
