const express = require('express')
const { Pool } = require('pg')
const io = require('socket.io')

const app = express()
const pool = new Pool({ connectionString: 'postgres://postgres:hunter2secret@db/postgres' })

app.get('/', (req, res) => res.sendFile('views/index.html'))
app.get('/votes', async (req, res) => res.json((await pool.query('SELECT vote, COUNT(*) FROM votes GROUP BY vote')).rows))
app.listen(80)
