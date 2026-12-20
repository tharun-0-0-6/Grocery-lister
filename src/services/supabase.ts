import { createClient } from '@supabase/supabase-js'
import type { Product } from '../types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && anonKey ? createClient(url, anonKey) : null
export const isSupabaseConfigured = () => supabase !== null

export async function fetchInitialProducts(): Promise<Product[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('products')
    .select('id,name,image_path,unit_type,category,is_active,image_version,created_at,updated_at')
    .eq('is_active', true)
    .order('name', { ascending: true })
  if (error) throw new Error(`Could not load products from Supabase: ${error.message}`)
  return (data ?? []) as Product[]
}

export function getSupabaseImageUrl(imagePath: string) {
  if (!supabase) return imagePath
  const { data } = supabase.storage.from('grocery-images').getPublicUrl(imagePath)
  return data.publicUrl
}
