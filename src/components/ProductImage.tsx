
import { useEffect, useState } from 'react'
import { getCachedProductImageUrl } from '../services/imageCacheService'

interface Props {
  productId: string
  imagePath: string
  imageVersion: string
  name: string
  className?: string
}

export function ProductImage({
  productId,
  imagePath,
  imageVersion,
  name,
  className = ''
}: Props) {
  const [source, setSource] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let objectUrl: string | null = null
    let active = true

    setSource(null)
    setFailed(false)

    async function loadImage() {
      try {
        const cachedUrl = await getCachedProductImageUrl(
          productId,
          imageVersion
        )

        if (!active) {
          if (cachedUrl) URL.revokeObjectURL(cachedUrl)
          return
        }

        if (cachedUrl) {
          objectUrl = cachedUrl
          setSource(cachedUrl)
        } else {
          setFailed(true)
        }
      } catch (error) {
        console.error(`Image loading failed: ${productId}`, error)
        if (active) setFailed(true)
      }
    }

    void loadImage()

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [productId, imageVersion])

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gray-100 text-gray-400 ${className}`}
        role="img"
        aria-label={`${name} image unavailable`}
      >
        Image unavailable
      </div>
    )
  }

  return (
    <img
      className={className}
      src={source ?? undefined}
      alt={name}
      onError={() => setFailed(true)}
    />
  )
}
