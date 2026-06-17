import { Router } from "express"
import { createProxyMiddleware, fixRequestBody } from "http-proxy-middleware"
import { requireAuth, requireRole } from "../middleware/authMiddleware.js"
import logger from "../utils/logger.js"

const TARGET = process.env.IPSP_URL ?? "http://localhost:3000"
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN ?? ""

function attachInternalHeaders(proxyReq, req) {
  proxyReq.removeHeader("Authorization")
  proxyReq.setHeader("X-Internal-Token", INTERNAL_TOKEN)
  if (req.user) {
    proxyReq.setHeader("X-User-Id", String(req.user.id))
    proxyReq.setHeader("X-User-Role", req.user.role)
  }
  fixRequestBody(proxyReq, req)
}

const httpProxy = createProxyMiddleware({
  target: TARGET,
  changeOrigin: true,
  on: {
    proxyReq: attachInternalHeaders,
    error(_err, _req, res) {
      res.status(502).json({ error: "Backend IPSP no disponible" })
    },
  },
})

export const ipspWsProxy = createProxyMiddleware({
  target: TARGET,
  changeOrigin: true,
  ws: true,
  pathRewrite: { "^/ws/ipsp": "" },
  on: {
    proxyReqWs(proxyReq, req) {
      proxyReq.setHeader("X-Internal-Token", INTERNAL_TOKEN)
      const clientIp = req.socket?.remoteAddress ?? "desconocido"
      logger.info(`[IPSP WS] Intento de conexión desde ${clientIp}`)
      // DEBUG — remover después de confirmar el token
      logger.debug(`[IPSP WS] Token enviado: "${INTERNAL_TOKEN}"`)
    },
    open(proxySocket) {
      const target = proxySocket.remoteAddress
        ? `${proxySocket.remoteAddress}:${proxySocket.remotePort}`
        : TARGET
      logger.info(`[IPSP WS] Conexión establecida con backend (${target})`)
    },
    close(_proxyRes, _proxySocket, _proxyHead) {
      logger.info("[IPSP WS] Conexión cerrada")
    },
    error(err, _req, socket) {
      logger.error(`[IPSP WS] Error: ${err.message}`)
      if (socket?.writable) socket.destroy()
    },
  },
})

const router = Router()

// Rutas autenticadas
router.get("/api/ipsp/auth/me", requireAuth, httpProxy)
router.get("/api/ipsp/historial/*path", requireAuth, httpProxy)

export { router as ipspRouter }
