const statusEl = document.getElementById('status');
const setStatus = (msg, cls = '') => { statusEl.textContent = msg; statusEl.className = cls; };

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

paypal.Buttons({
  async createOrder() {
    setStatus('');
    const amount = document.getElementById('amount').value;
    const { id } = await postJson('/api/orders', { amount });
    return id;
  },
  async onApprove(data) {
    setStatus('Capturing payment…');
    const result = await postJson(`/api/orders/${data.orderID}/capture`);
    setStatus(`Payment ${result.status}: ${result.amount?.value ?? ''} ${result.amount?.currency_code ?? ''}`, 'ok');
  },
  onError(err) {
    setStatus(err.message || 'Something went wrong', 'error');
  },
}).render('#paypal');
