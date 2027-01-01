document.querySelector('#kovo-select')?.addEventListener('click', () => {
  const frame = wp.media({ title: 'Choose product photos', library: { type: 'image' }, multiple: true })
  frame.on('select', () => {
    const photos = frame.state().get('selection').toJSON()
    document.querySelector('input[name="media"]').value = photos.map(photo => photo.id).join(',')
    document.querySelector('#kovo-photos').replaceChildren(...photos.map(photo => {
      const image = new Image(100)
      image.src = photo.sizes?.thumbnail?.url || photo.url
      image.alt = photo.alt || ''
      return image
    }))
  })
  frame.open()
})

const regular = document.querySelector('.kovo-form [name=regular]')
const sale = document.querySelector('.kovo-form [name=sale]')
if (regular && sale) {
  const discount = document.createElement('output')
  discount.setAttribute('aria-live', 'polite')
  sale.after(discount)
  function refreshDiscount() {
    const full = regular.valueAsNumber
    const reduced = sale.valueAsNumber
    const invalid = reduced >= full
    sale.setCustomValidity(invalid ? 'Enter a lower price or clear the sale price.' : '')
    discount.textContent = reduced > 0 && reduced < full
      ? Math.round((1 - reduced / full) * 100) + '% off'
      : ''
  }
  regular.addEventListener('input', refreshDiscount)
  sale.addEventListener('input', refreshDiscount)
  refreshDiscount()
}
