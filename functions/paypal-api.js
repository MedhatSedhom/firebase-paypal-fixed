'use strict';

const BASES = {
  sandbox: 'https://api-m.sandbox.paypal.com',
  live: 'https://api-m.paypal.com',
};
const CURRENCIES = new Set(['EUR', 'USD', 'GBP', 'CHF', 'PLN', 'SEK']);

class PayPalError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'PayPalError';
    this.status = status;
    this.details = details;
  }
}

function baseUrl(env = process.env.PAYPAL_ENV || 'sandbox') {
  const url = BASES[env];
  if (!url) throw new Error(`Unknown PAYPAL_ENV "${env}" (use sandbox or live)`);
  return url;
}

/** Validates and normalises an amount like "12.5" -> "12.50". */
function normaliseAmount(value) {
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > 10000) {
    throw new PayPalError('amount must be a number between 0 and 10000', 400);
  }
  if (Math.round(n * 100) !== n * 100 && Math.abs(Math.round(n * 100) - n * 100) > 1e-6) {
    throw new PayPalError('amount must have at most 2 decimal places', 400);
  }
  return n.toFixed(2);
}

function normaliseCurrency(value = process.env.DEFAULT_CURRENCY || 'EUR') {
  const c = String(value).toUpperCase();
  if (!CURRENCIES.has(c)) throw new PayPalError(`unsupported currency ${c}`, 400);
  return c;
}

async function request(path, { method = 'POST', headers = {}, body, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${baseUrl()}${path}`, { method, headers, body });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    throw new PayPalError(data.message || data.error_description || `PayPal responded ${res.status}`, res.status, data);
  }
  return data;
}

function createClient({ clientId = process.env.PAYPAL_CLIENT_ID, secret = process.env.PAYPAL_SECRET, fetchImpl = fetch, now = Date.now } = {}) {
  let cached = null; // { token, expiresAt }

  async function getToken() {
    if (!clientId || !secret) throw new PayPalError('PAYPAL_CLIENT_ID and PAYPAL_SECRET must be set', 500);
    if (cached && cached.expiresAt > now() + 60_000) return cached.token;
    const auth = Buffer.from(`${clientId}:${secret}`).toString('base64');
    const data = await request('/v1/oauth2/token', {
      fetchImpl,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
    });
    cached = { token: data.access_token, expiresAt: now() + (data.expires_in || 0) * 1000 };
    return cached.token;
  }

  async function createOrder({ amount, currency, description, shipping } = {}) {
    const token = await getToken();
    const unit = {
      amount: { currency_code: normaliseCurrency(currency), value: normaliseAmount(amount) },
    };
    if (description) unit.description = String(description).slice(0, 127);
    if (shipping) unit.shipping = { address: shipping };
    return request('/v2/checkout/orders', {
      fetchImpl,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ intent: 'CAPTURE', purchase_units: [unit] }),
    });
  }

  async function captureOrder(orderId) {
    if (!/^[A-Z0-9]{5,40}$/.test(String(orderId))) throw new PayPalError('invalid order id', 400);
    const token = await getToken();
    return request(`/v2/checkout/orders/${orderId}/capture`, {
      fetchImpl,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    });
  }

  return { getToken, createOrder, captureOrder };
}

module.exports = { createClient, normaliseAmount, normaliseCurrency, baseUrl, PayPalError };
