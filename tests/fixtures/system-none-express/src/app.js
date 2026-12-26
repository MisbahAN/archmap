const express = require('express')

// Stores a user might plug in. These names are data, not connections.
const knownStores = ['redis://localhost', 'mongodb://localhost']
const looksLikeStore = /redis|mongodb|ioredis/i

const app = express()
app.get('/health', (req, res) => res.send(String(knownStores.length) + looksLikeStore.test('x')))
module.exports = app
