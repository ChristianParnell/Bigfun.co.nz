export const amountValue = cents => (cents / 100).toFixed(2);

export function exactAmount(amount, cents, currency = 'NZD') {
  return (currency === 'NZD' || currency === 'USD') &&
    amount?.currency_code === currency &&
    amount.value === amountValue(cents);
}

export function validateOrder(order, row, merchant) {
  const units = order?.purchase_units;

  if (order?.id !== row.session_id ||
      order.intent !== 'CAPTURE' ||
      !Array.isArray(units) ||
      units.length !== 1) return false;

  const u = units[0];

  return u.reference_id === row.id &&
    u.custom_id === row.id &&
    u.payee?.merchant_id === merchant &&
    exactAmount(
      u.amount,
      row.expected_amount + row.shipping_amount,
      row.currency ?? 'NZD'
    );
}

export function completedCapture(order, row) {
  const captures = order?.purchase_units?.[0]?.payments?.captures;

  if (order?.status !== 'COMPLETED' ||
      !Array.isArray(captures) ||
      captures.length !== 1) return null;

  const c = captures[0];

  return c.status === 'COMPLETED' &&
    c.final_capture === true &&
    typeof c.id === 'string' &&
    exactAmount(
      c.amount,
      row.expected_amount + row.shipping_amount,
      row.currency ?? 'NZD'
    ) ? c : null;
}
