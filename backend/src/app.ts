/**
 * App entrypoint for tests and legacy imports.
 *
 * IMPORTANT: This file re-exports the production Express app from config/server.ts
 * so that tests exercise the SAME middleware chain as production (CSRF, Passport,
 * cookieParser, security headers, request logging, etc.).
 *
 * Previously this file created a SECOND Express instance with a different middleware
 * stack, meaning security middleware was never tested. (Finding C5 from forensic audit)
 */

import { createServer } from 'http';
import { app } from './config/server';
import { prisma } from './lib/prisma';
import { WebSocketService } from './services/WebSocketService';

const server = createServer(app);
const webSocketService = new WebSocketService(server);

export { app, prisma, server, webSocketService };
export default app;
