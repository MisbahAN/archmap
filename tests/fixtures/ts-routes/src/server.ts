import express, { Router } from 'express'
import passport from 'passport'
import { z } from 'zod'
import { authenticate } from './auth'

const app = express()
const router = Router()
const createUser = z.object({ name: z.string() })
const PATH = '/dynamic'

router.get('/users', listUsers)
router.post('/users', authenticate, (req, res) => {
  createUser.parse(req.body)
  res.json(JSON.parse('{}'))
})
router.delete('/users/:id', passport.authenticate('jwt'), removeUser)
app.get(PATH, (req, res) => res.send('x'))
app.get('setting')
app.all('/health', (_req, res) => res.send('ok'))
const cache = new Map()
cache.get('/users')

function listUsers() {}
function removeUser() {}
