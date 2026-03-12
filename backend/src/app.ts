// Express 应用配置
import express from 'express'
import cors from 'cors'
import paperRoutes from './routes/paper.routes'
import { errorMiddleware } from './middlewares/error.middleware'
import { success } from './utils/response'

const app = express()
app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => {
  success(res, { status: 'ok', timestamp: new Date().toISOString() })
})

app.use('/api/papers', paperRoutes)
app.use(errorMiddleware)

export default app
