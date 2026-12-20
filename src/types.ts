export type UnitType = 'kg' | 'litre' | 'number' | 'rupee'

export interface Product {
  id: string
  name: string
  image_path: string
  unit_type: UnitType
  category?: string
  is_active: boolean
  image_version: string
  created_at?: string
  updated_at?: string
}

export interface CartItem {
  productId: string
  name: string
  unitType: UnitType
  quantity: number
  imagePath: string
  imageVersion: string
}

export interface SavedList {
  id: string
  name: string
  createdAt: string
  items: CartItem[]
}

export interface FavoriteList {
  id: string
  name: string
  createdAt: string
  items: CartItem[]
}
