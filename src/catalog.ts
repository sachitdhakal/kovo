export const departments = ['Men', 'Women', 'Kids', 'New Arrivals', 'Sale'] as const
export type Department = (typeof departments)[number] | 'Home'
export const categories = [
  'All Shoes',
  'Sneakers',
  'Running',
  'Casual',
  'Formal',
  'Boots',
  'Sandals',
] as const
export type Category = (typeof categories)[number]
type Audience = 'Men' | 'Women' | 'Kids'

export type Product = {
  id: number
  name: string
  category: Exclude<Category, 'All Shoes'>
  color: string
  price: number
  originalPrice?: number
  isNew?: boolean
  audience: Audience[]
  sizes: number[]
  image: string
  description: string
}

const men = [40, 41, 42, 43, 44, 45]
const women = [35, 36, 37, 38, 39, 40, 41]
const adult = [36, 37, 38, 39, ...men]
const kids = [28, 29, 30, 31, 32, 33, 34, 35]

// Local storefront fixtures. Replace this list with mapped WordPress products.
const fixtures: Omit<Product, 'image'>[] = [
  {
    id: 1,
    name: 'Court 01',
    category: 'Sneakers',
    color: 'Ivory / Forest',
    price: 4250,
    audience: ['Men', 'Women'],
    sizes: adult,
    isNew: true,
    description:
      'A retro court silhouette with soft suede overlays, a padded collar and a low-profile gum sole.',
  },
  {
    id: 2,
    name: 'Aero Run',
    category: 'Running',
    color: 'Triple Black',
    price: 4850,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'Lightweight mesh, tonal overlays and a sculpted foam midsole for a cushioned stride.',
  },
  {
    id: 3,
    name: 'Forma Suede',
    category: 'Casual',
    color: 'Sand',
    price: 3600,
    originalPrice: 4500,
    audience: ['Men', 'Women'],
    sizes: adult,
    description:
      'A soft suede upper and low rubber cupsole give this everyday lace-up a clean, relaxed profile.',
  },
  {
    id: 4,
    name: 'Alto Chelsea',
    category: 'Boots',
    color: 'Espresso',
    price: 5750,
    audience: ['Men'],
    sizes: men,
    isNew: true,
    description: 'Rich brown leather with stretch side panels, a rear pull loop and a stacked heel.',
  },
  {
    id: 5,
    name: 'Flux 02',
    category: 'Running',
    color: 'Silver / Slate',
    price: 5150,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'Layered silver panels over open mesh, with a cushioned sole and flexible tread.',
  },
  {
    id: 6,
    name: 'Sloane Penny',
    category: 'Formal',
    color: 'Black',
    price: 4600,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'A polished slip-on loafer with a classic penny strap and stitched apron toe.',
  },
  {
    id: 7,
    name: 'Studio Low',
    category: 'Sneakers',
    color: 'Pure White',
    price: 3950,
    audience: ['Men', 'Women'],
    sizes: adult,
    isNew: true,
    description: 'A tonal low-top with smooth panels, flat laces and a lightly padded heel.',
  },
  {
    id: 8,
    name: 'Cove',
    category: 'Sandals',
    color: 'Taupe',
    price: 2400,
    originalPrice: 3000,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'Two adjustable suede straps and a contoured cork footbed with a light rubber base.',
  },
  {
    id: 9,
    name: 'Terra Trail',
    category: 'Sneakers',
    color: 'Olive / Orange',
    price: 5250,
    audience: ['Men'],
    sizes: men,
    description: 'A textured olive upper with reinforced suede panels and a rugged lugged outsole.',
  },
  {
    id: 10,
    name: 'Lane Oxford',
    category: 'Formal',
    color: 'Black',
    price: 5350,
    audience: ['Men'],
    sizes: men,
    description: 'A streamlined leather dress shoe with closed lacing and a low block heel.',
  },
  {
    id: 11,
    name: 'Strata',
    category: 'Running',
    color: 'White / Mist',
    price: 4400,
    originalPrice: 5500,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'A breathable mesh upper on a sculpted foam platform, finished with tonal laces.',
  },
  {
    id: 12,
    name: 'Club 72',
    category: 'Sneakers',
    color: 'Navy / Cream',
    price: 4150,
    audience: ['Men', 'Women'],
    sizes: adult,
    isNew: true,
    description: 'A low-profile suede trainer with contrasting cream details and a grippy gum sole.',
  },
  {
    id: 13,
    name: 'Dune Chukka',
    category: 'Boots',
    color: 'Camel',
    price: 4950,
    audience: ['Men'],
    sizes: men,
    description: 'A tan suede ankle boot with simple open lacing and a softly rounded toe.',
  },
  {
    id: 14,
    name: 'Court Bloom',
    category: 'Sneakers',
    color: 'Blush / Ivory',
    price: 4250,
    audience: ['Women'],
    sizes: women,
    isNew: true,
    description: 'A vintage court sneaker in soft blush, with pale contrast panels and a gum outsole.',
  },
  {
    id: 15,
    name: 'Ease Slide',
    category: 'Sandals',
    color: 'Black',
    price: 1600,
    audience: ['Men', 'Women'],
    sizes: adult,
    description: 'An easy slip-on with a wide strap and a molded footbed for days off.',
  },
  {
    id: 16,
    name: 'Dash Mini',
    category: 'Running',
    color: 'Cherry Red',
    price: 2650,
    audience: ['Kids'],
    sizes: kids,
    isNew: true,
    description: 'Two easy straps, a soft collar and a lightweight sole for active little feet.',
  },
  {
    id: 17,
    name: 'Deck Low',
    category: 'Casual',
    color: 'Black / White',
    price: 3150,
    originalPrice: 3500,
    audience: ['Men', 'Women', 'Kids'],
    sizes: [...kids, ...adult],
    description: 'A classic canvas skate shoe with contrasting white laces and a flat rubber sole.',
  },
  {
    id: 18,
    name: 'Sky Mini',
    category: 'Sneakers',
    color: 'Sky / Cream',
    price: 2250,
    originalPrice: 2500,
    audience: ['Kids'],
    sizes: kids,
    description: 'A pastel everyday sneaker with adjustable straps and a cushioned heel.',
  },
]

export const products: Product[] = fixtures.map((product) => ({
  ...product,
  image: '/images/' + product.id + '.webp',
}))

export function collection(department: Department) {
  if (department === 'Home') return products
  if (department === 'Sale') return products.filter((p) => p.originalPrice)
  if (department === 'New Arrivals') return products.filter((p) => p.isNew)
  const list = products.filter((p) => p.audience.includes(department))
  const featured = department === 'Women' ? 14 : department === 'Kids' ? 16 : 1
  return list.sort((a, b) => Number(b.id === featured) - Number(a.id === featured))
}

export const priceLabel = (amount: number) => 'NPR ' + amount.toLocaleString('en-US')
export const freeDelivery = 5000
export const deliveryFee = 150
export type BagItem = { id: number; size: number; quantity: number }
