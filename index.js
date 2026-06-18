import "dotenv/config"
import express from "express"
import cors from "cors"
import http from "http"
import { connectDatabase } from "./config/database.js"
import logger from "./utils/logger.js"
import authRouter from "./routes/auth.js"
import usersRouter from "./routes/users.js"
import { ipspRouter, ipspWsProxy } from "./routes/ipsp.js"
import { naturisaRouter, naturisaWsProxy } from "./routes/naturisa.js"

const app = express()
const PORT = process.env.PORT || 8080

app.use(cors())
app.use(express.json())

// Rutas propias del gateway
app.use("/api/auth", authRouter)
app.use("/api/users", usersRouter)

// Proxy hacia backend IPSP
app.use(ipspRouter)

// Proxy hacia backend Naturisa
app.use(naturisaRouter)

const server = http.createServer(app)

// Enrutador de upgrades WebSocket — agregar un bloque por cada backend con WS
server.on("upgrade", (req, socket, head) => {
  if (req.url?.startsWith("/ws/ipsp")) {
    ipspWsProxy.upgrade(req, socket, head)
    return
  }
  if (req.url?.startsWith("/ws/naturisa")) {
    naturisaWsProxy.upgrade(req, socket, head)
    return
  }
  socket.destroy()
})

connectDatabase()
  .then(() => {
    server.listen(PORT, () => {
      logger.info(`[Gateway] Escuchando en puerto ${PORT}`)
    })
  })
  .catch((err) => {
    logger.error(`[Gateway] Error al iniciar: ${err.message}`)
    process.exit(1)
  })
