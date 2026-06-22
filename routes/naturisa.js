import { Router } from "express";
import { createProxyMiddleware, fixRequestBody } from "http-proxy-middleware";
import { requireAuth } from "../middleware/authMiddleware.js";
import logger from "../utils/logger.js";

const TARGET = process.env.NATURISA_URL ?? "http://localhost:3010";
const INTERNAL_TOKEN = process.env.INTERNAL_TOKEN ?? "";

function attachInternalHeaders(proxyReq, req) {
  proxyReq.removeHeader("Authorization");
  proxyReq.setHeader("X-Internal-Token", INTERNAL_TOKEN);
  if (req.user) {
    proxyReq.setHeader("X-User-Id", String(req.user.id));
    proxyReq.setHeader("X-User-Role", req.user.role);
  }
  fixRequestBody(proxyReq, req);

  logger.debug({
    msg: "[Naturisa HTTP] Solicitud proxeada",
    method: proxyReq.method,
    path: proxyReq.path,
    token: INTERNAL_TOKEN ? `"${INTERNAL_TOKEN}"` : "(vacío)",
    userId: req.user?.id,
    userRole: req.user?.role,
  });
}

const httpProxy = createProxyMiddleware({
  target: TARGET,
  changeOrigin: true,
  on: {
    proxyReq: attachInternalHeaders,
    proxyRes(proxyRes, req) {
      logger.debug({
        msg: "[Naturisa HTTP] Respuesta del backend",
        status: proxyRes.statusCode,
        path: req.url,
      });
    },
    error(_err, _req, res) {
      res.status(502).json({ error: "Backend Naturisa no disponible" });
    },
  },
});

export const naturisaWsProxy = createProxyMiddleware({
  target: TARGET,
  changeOrigin: true,
  ws: true,
  pathRewrite: { "^/ws/naturisa": "" },
  on: {
    proxyReqWs(proxyReq, req) {
      proxyReq.setHeader("X-Internal-Token", INTERNAL_TOKEN);
      const clientIp = req.socket?.remoteAddress ?? "desconocido";
      logger.info(`[Naturisa WS] Intento de conexión desde ${clientIp}`);
    },
    open(proxySocket) {
      const target = proxySocket.remoteAddress
        ? `${proxySocket.remoteAddress}:${proxySocket.remotePort}`
        : TARGET;
      logger.info(`[Naturisa WS] Conexión establecida con backend (${target})`);
    },
    close(_proxyRes, _proxySocket, _proxyHead) {
      logger.info("[Naturisa WS] Conexión cerrada");
    },
    error(err, _req, socket) {
      logger.error(`[Naturisa WS] Error: ${err.message}`);
      if (socket?.writable) socket.destroy();
    },
  },
});

const router = Router();

router.get("/api/naturisa/auth/me", requireAuth, httpProxy);
router.get("/api/naturisa/:sector/historial/*path", requireAuth, httpProxy);

export { router as naturisaRouter };
