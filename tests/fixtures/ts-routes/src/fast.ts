import Fastify from 'fastify'
const fastify = Fastify()
fastify.route({ method: ['GET', 'POST'], url: '/items', preHandler: requireAuth, handler: items })
fastify.get('/ping', async () => 'pong')
function requireAuth() {}
function items() {}
