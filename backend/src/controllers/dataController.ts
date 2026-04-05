import { SessionStatus, SessionType } from '@prisma/client';
import { Request, Response } from 'express';
import { existsSync } from 'fs';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { prisma } from '../lib/prisma';
import { DataProcessor } from '../services/dataProcessor';
import { createLogger } from '../utils/logger';

const logger = createLogger('DataController');
const dataProcessor = new DataProcessor();

interface StabilityMeasurement {
    timestamp: Date;
    roll: number | null;
    pitch: number | null;
    yaw: number | null;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    accmag: number;
    si: number;
}

interface Session {
    id: string;
    vehicleId: string;
    userId: string;
    startTime: Date;
    endTime: Date | null;
    status: SessionStatus;
    type: SessionType;
    stabilityMeasurements: StabilityMeasurement[];
    gpsMeasurements: unknown[];
    canMeasurements: unknown[];
    vehicle: unknown;
}

export class DataController {
    public async uploadFile(req: Request, res: Response): Promise<void> {
        try {
            if (!req.file) {
                res.status(400).json({ error: 'No file uploaded' });
                return;
            }

            const { vehicleId, date } = req.body;
            const organizationId = req.orgId;
            if (!organizationId || !vehicleId || !date) {
                res.status(400).json({
                    error: 'Missing required fields: organizationId, vehicleId, date'
                });
                return;
            }

            // Create directory structure
            const basePath = join(
                process.cwd(),
                'data',
                'organizations',
                organizationId,
                'vehicles',
                vehicleId,
                date.replace(/-/g, '')
            );

            // Create directories for each type
            const types = ['stability', 'gps', 'can'];
            for (const type of types) {
                const typePath = join(basePath, type);
                if (!existsSync(typePath)) {
                    await mkdir(typePath, { recursive: true });
                }
            }

            // Save file
            const filePath = join(basePath, req.file.originalname);
            await writeFile(filePath, req.file.buffer);

            // Process file
            await dataProcessor.processFile(filePath, req.user?.id ?? '');

            res.status(200).json({
                message: 'File uploaded and processed successfully',
                path: filePath
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error uploading file:', error);
            res.status(500).json({
                error: 'Error processing file',
                details: msg
            });
        }
    }

    public async getSessions(req: Request, res: Response): Promise<void> {
        try {
            const { vehicleId, startDate, endDate } = req.query;
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de acceso a sesiones sin organizationId');
                res.status(400).json({
                    success: false,
                    message: 'Se requiere organizationId'
                });
                return;
            }

            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    ...(vehicleId && {
                        vehicle: {
                            licensePlate: vehicleId as string
                        }
                    }),
                    startTime: {
                        gte: startDate ? new Date(startDate as string) : undefined,
                        lte: endDate ? new Date(endDate as string) : undefined
                    }
                },
                include: {
                    StabilityMeasurement: true,
                    GpsMeasurement: true,
                    CanMeasurement: true,
                    Vehicle: true
                },
                orderBy: {
                    startTime: 'desc'
                }
            });

            res.status(200).json(sessions);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error fetching sessions:', error);
            res.status(500).json({
                error: 'Error fetching sessions',
                details: msg
            });
        }
    }

    public async getSessionDetails(req: Request, res: Response): Promise<void> {
        try {
            const { sessionId } = req.params;
            const orgId = req.orgId;

            const session = await prisma.session.findFirst({
                where: { id: sessionId, organizationId: orgId },
                include: {
                    StabilityMeasurement: {
                        select: {
                            timestamp: true,
                            roll: true,
                            pitch: true,
                            yaw: true,
                            ax: true,
                            ay: true,
                            az: true,
                            gx: true,
                            gy: true,
                            gz: true,
                            accmag: true,
                            si: true
                        }
                    },
                    GpsMeasurement: true,
                    CanMeasurement: true,
                    Vehicle: true
                }
            });

            if (!session) {
                res.status(404).json({ error: 'Session not found' });
                return;
            }

            // Transformar los datos de estabilidad al formato esperado
            const transformedSession = {
                ...session,
                stabilityData: session.StabilityMeasurement.map((data) => ({
                    timestamp: data.timestamp,
                    roll: data.roll,
                    pitch: data.pitch,
                    yaw: data.yaw,
                    ay: data.ay,
                    gx: data.gx,
                    az: data.az,
                    accmag: data.accmag,
                    si: data.si
                }))
            };

            res.status(200).json(transformedSession);
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error fetching session details:', error);
            res.status(500).json({
                error: 'Error fetching session details',
                details: msg
            });
        }
    }
}
