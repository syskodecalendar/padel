/**
 * Runs before React on /booking/payment/return — notify booking tab and close payment tab ASAP.
 */
(function benefitPaymentHandoff() {
  var path = window.location.pathname || '';
  if (!path.includes('/booking/payment/return')) return;

  var params = new URLSearchParams(window.location.search);
  var trackId = params.get('trackId') || params.get('trackid') || '';
  var outcome = params.get('outcome') || '';
  var bookingId = params.get('bookingId') || '';
  var paymentId = params.get('paymentId') || '';

  try {
    var stored = JSON.parse(localStorage.getItem('padel_benefit_checkout') || 'null');
    if (stored) {
      trackId = trackId || stored.trackId || '';
      bookingId = bookingId || stored.bookingId || '';
      paymentId = paymentId || stored.paymentId || '';
    }
  } catch (e) {}

  var isPopup = false;
  try {
    isPopup = Boolean(window.opener && !window.opener.closed);
  } catch (e) {}
  if (!isPopup) {
    try {
      isPopup = Boolean(localStorage.getItem('padel_benefit_checkout'));
    } catch (e2) {}
  }

  if (!isPopup && !trackId && !bookingId && !outcome) return;

  var mapped = outcome === 'success'
    ? 'success'
    : (outcome === 'failed' || outcome === 'cancelled' || outcome === 'canceled')
      ? 'failed'
      : 'pending';

  var message = {
    type: 'checkout-complete',
    ts: Date.now(),
    outcome: mapped,
    trackId: trackId || null,
    bookingId: bookingId || null,
    paymentId: paymentId || null
  };

  try {
    var channel = new BroadcastChannel('padel-benefit-checkout');
    channel.postMessage(message);
    channel.close();
  } catch (e) {}

  try {
    localStorage.setItem('padel-benefit-checkout-event', JSON.stringify(message));
  } catch (e) {}

  try {
    if (window.opener && !window.opener.closed) window.opener.focus();
  } catch (e) {}

  window.close();
})();
