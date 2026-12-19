 const currency = order.currency ?? 'NZD';
 const lines = [
   test ? 'SANDBOX TEST ONLY - DO NOT DISPATCH. No real money received.' : 'PAYMENT CONFIRMED',
   physical ? (test ? 'Test delivery information follows.' : 'Action required: manually dispatch this order.') : 'Digital software order. Customer email fulfilment is tracked separately.',
   'Order number: ' + order.id,
   'PayPal capture: ' + order.capture_id,
   'Paid at (UTC): ' + order.paid_at,
   'Product: ' + (physical ? 'BFIO I/O board' : 'Kiwi-Booth software'),
   'Quantity: 1',
   'Item: ' + currency + ' ' + (order.expected_amount / 100).toFixed(2),
   'Shipping: ' + currency + ' ' + (order.shipping_amount / 100).toFixed(2),
   'Total: ' + currency + ' ' + (order.amount_total / 100).toFixed(2),
   '',
   'CUSTOMER DETAILS',
   'Name: ' + contact.name,
   'Email: ' + contact.email,
   'Phone: ' + contact.phone
 ];
