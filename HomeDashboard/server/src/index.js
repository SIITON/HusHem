import { createApp } from './app.js'
const runtime = createApp(process.env.DATA_DIR || './data', process.env)
const server = runtime.app.listen(Number(process.env.PORT || 8080), () =>
  console.log('Hemma', server.address().port),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    server.close(() => runtime.close())
    setTimeout(() => server.closeAllConnections(), 4000).unref()
  })
