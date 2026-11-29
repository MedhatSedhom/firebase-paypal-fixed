'use strict';

const path = require('node:path');
const express = require('express');
const { createClient, PayPalError } = require('./paypal-api');

function buildApp({ paypal = createClient(), clientId = process.env.PAYPAL_CLIENT_ID } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('views', path.join(__dirname, 'views'));
  app.set('view engine', 'ejs');
  app.use(express.json({ limit: '10kb' }));

  app.get('/healthz', (req, res) => res.json({ status: 'ok' }));

  app.get(['/', '/paypal'], (req, res) => {
    res.render('index', { paypalClientId: clientId, currency: process.env.DEFAULT_CURRENCY || 'EUR' });
  });

  app.post('/api/orders', async (req, res, next) => {
    try {
      const { amount, currency, description } = req.body || {};
      const order = await paypal.createOrder({ amount, currency, description });
      res.status(201).json({ id: order.id, status: order.status });
    } catch (err) { next(err); }
  });

  app.post('/api/orders/:id/capture', async (req, res, next) => {
    try {
      const capture = await paypal.captureOrder(req.params.id);
      const payment = capture.purchase_units?.[0]?.payments?.captures?.[0];
      res.json({ id: capture.id, status: capture.status, captureId: payment?.id, amount: payment?.amount });
    } catch (err) { next(err); }
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err instanceof PayPalError && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 && !(err instanceof PayPalError) ? 'internal error' : err.message });
  });

  return app;
}

module.exports = { buildApp };
