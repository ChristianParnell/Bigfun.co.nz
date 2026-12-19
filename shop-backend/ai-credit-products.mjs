export const creditProducts = Object.freeze({
  ai100: Object.freeze({
    label: 'Kiwi Booth AI Starter',
    credits: 100,
    amount: 1500,
    currency: 'USD'
  }),
  ai500: Object.freeze({
    label: 'Kiwi Booth AI Pro',
    credits: 500,
    amount: 6900,
    currency: 'USD'
  }),
  ai1000: Object.freeze({
    label: 'Kiwi Booth AI Event Pro',
    credits: 1000,
    amount: 11900,
    currency: 'USD'
  })
});

export function getCreditProduct(id) {
  if (typeof id !== 'string') return null;
  return Object.hasOwn(creditProducts, id)
    ? creditProducts[id]
    : null;
}
