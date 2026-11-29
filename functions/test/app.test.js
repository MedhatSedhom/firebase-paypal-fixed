'use strict';
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { buildApp } = require('../app');
const { PayPalError } = require('../paypal-api');

const paypal = {
  async createOrder({ amount }) {
    if (amount === 'bad') throw new PayPalError('amount must be a number', 400);
    return { id: 'ORDER1', status: 'CREATED' };
  },
  async captureOrder(id) {
    return { id, status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP1', amount: { value: '10.00', currency_code: 'EUR' } }] } }] };
  },
};
const app = buildApp({ paypal, clientId: 'test-client' });

test('health check', async () => {
  await request(app).get('/healthz').expect(200, { status: 'ok' });
});

test('renders checkout page with client id', async () => {
  const res = await request(app).get('/paypal').expect(200);
  assert.match(res.text, /client-id=test-client/);
});

test('creates an order', async () => {
  await request(app).post('/api/orders').send({ amount: '10' }).expect(201, { id: 'ORDER1', status: 'CREATED' });
});

test('validation errors return 400', async () => {
  const res = await request(app).post('/api/orders').send({ amount: 'bad' }).expect(400);
  assert.match(res.body.error, /amount/);
});

test('captures an order server-side', async () => {
  const res = await request(app).post('/api/orders/ORDER1/capture').expect(200);
  assert.strictEqual(res.body.status, 'COMPLETED');
  assert.strictEqual(res.body.captureId, 'CAP1');
});
