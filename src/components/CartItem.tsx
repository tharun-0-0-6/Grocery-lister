import type { CartItem as CartItemType } from '../types'
import { ProductImage } from './ProductImage'
import { QuantitySelector } from './QuantitySelector'

interface Props {
  item: CartItemType
  onChange: (quantity: number) => void
  onRemove: () => void
}

export function CartItem({ item, onChange, onRemove }: Props) {
  return (
    <article className="cart-item">
      <ProductImage
        productId={item.productId}
        imagePath={item.imagePath}
        imageVersion={item.imageVersion}
        name={item.name}
        className="cart-thumb"
      />
      <div className="cart-item-name">
        <strong>{item.name}</strong>
        <span>{item.unitType === 'number' ? 'Pieces' : item.unitType === 'litre' ? 'Litres' : item.unitType === 'rupee' ? 'Rupees' : 'Kilograms'}</span>
      </div>
      <QuantitySelector unitType={item.unitType} value={item.quantity} onChange={onChange} />
      <button className="remove-button" type="button" onClick={onRemove} aria-label={`Remove ${item.name}`}>
        Remove
      </button>
    </article>
  )
}
