export async function shareText(text: string) {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'My Grocery List', text })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }

  await navigator.clipboard.writeText(text)
  return 'copied'
}
