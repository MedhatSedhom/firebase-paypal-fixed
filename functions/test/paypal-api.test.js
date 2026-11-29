'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createClient, normaliseAmount, normaliseCurrency, PayPalError } = require('../paypal-api');

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url, opts) => {
    calls.push({ url, opts });
    const key = Object.keys(routes).find((k) => url.endsWith(k));
    const [status, body] = routes[key] || [404, { message: 'not found' }];
    return { ok: status < 400, status, text: async () => JSON.stringify(body) };
  };
  impl.calls = calls;
  return impl;
}

test('normaliseAmount formats and validates', () => {
  assert.strictEqual(normaliseAmount('12.5'), '12.50');
  assert.strictEqual(normaliseAmount(3), '3.00');
  for (const bad of ['abc', -1, 0, 20000, '1.234', null]) {
    assert.throws(() => normaliseAmount(bad), PayPalError);
  }
});

test('normaliseCurrency accepts known codes only', () => {
  assert.strictEqual(normaliseCurrency('usd'), 'USD');
  assert.throws(() => normaliseCurrency('XYZ'), PayPalError);
});

test('createOrder sends amount and caches the token', async () => {
  const f = fakeFetch({
    '/v1/oauth2/token': [200, { access_token: 'tok', expires_in: 3600 }],
    '/v2/checkout/orders': [201, { id: 'ORDER123', status: 'CREATED' }],
  });
  const client = createClient({ clientId: 'id', secret: 's', fetchImpl: f });
  const order = await client.createOrder({ amount: '9.9', currency: 'EUR' });
  await client.createOrder({ amount: 1 });
  assert.strictEqual(order.id, 'ORDER123');
  assert.strictEqual(f.calls.filter((c) => c.url.endsWith('/token')).length, 1);
  const body = JSON.parse(f.calls[1].opts.body);
  assert.deepStrictEqual(body.purchase_units[0].amount, { currency_code: 'EUR', value: '9.90' });
});

test('PayPal errors are surfaced, not swallowed', async () => {
  const f = fakeFetch({ '/v1/oauth2/token': [401, { error_description: 'Client Authentication failed' }] });
  const client = createClient({ clientId: 'id', secret: 'bad', fetchImpl: f });
  await assert.rejects(client.createOrder({ amount: 1 }), (e) => e.status === 401 && /Authentication/.test(e.message));
});

test('missing credentials fail clearly', async () => {
  const client = createClient({ clientId: '', secret: '', fetchImpl: fakeFetch({}) });
  await assert.rejects(client.getToken(), /must be set/);
});

test('captureOrder rejects malformed ids', async () => {
  const client = createClient({ clientId: 'id', secret: 's', fetchImpl: fakeFetch({}) });
  await assert.rejects(client.captureOrder('../../v1/evil'), /invalid order id/);
});
