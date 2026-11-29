'use strict';

const { onRequest } = require('firebase-functions/v2/https');
const { buildApp } = require('./app');

exports.app = onRequest({ region: 'europe-west1' }, buildApp());
