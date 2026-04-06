import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { DeliverableStatus, IncidentStatus } from '@prisma/client';

function calculateOverallStatus(
  fileUploaded: DeliverableStatus,
  fileSizeStatus: DeliverableStatus,
  stabilityStatus: DeliverableStatus,
  eventsStatus: DeliverableStatus,
  gpsStatus: DeliverableStatus,
  rotativeStatus: DeliverableStatus,
  canStatus: DeliverableStatus
): DeliverableStatus {
  const statuses = [fileUploaded, fileSizeStatus, stabilityStatus, eventsStatus, gpsStatus, rotativeStatus, canStatus];
  
  if (statuses.every(s => s === DeliverableStatus.OK)) {
    return DeliverableStatus.OK;
  }
  
  if (statuses.some(s => s === DeliverableStatus.ERROR)) {
    return DeliverableStatus.ERROR;
  }
  
  return DeliverableStatus.REVISAR;
}

export async function getDeliverableVehicles(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    
    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const vehicles = await prisma.deliverableVehicle.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' }
    });

    res.json({ success: true, data: vehicles });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching vehicles:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function createDeliverableVehicle(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { name, licensePlate, identifier, active = true } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    if (!name || !licensePlate || !identifier) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const existing = await prisma.deliverableVehicle.findUnique({
      where: { identifier_organizationId: { identifier, organizationId } }
    });

    if (existing) {
      return res.status(409).json({ success: false, error: 'Vehicle already exists' });
    }

    const vehicle = await prisma.deliverableVehicle.create({
      data: { name, licensePlate, identifier, organizationId, active }
    });

    logger.info('[DELIVERABLES] Created vehicle:', vehicle.id);
    res.json({ success: true, data: vehicle });
  } catch (error) {
    logger.error('[DELIVERABLES] Error creating vehicle:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function updateDeliverableVehicle(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { id } = req.params;
    const { name, licensePlate, identifier, active } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const vehicle = await prisma.deliverableVehicle.update({
      where: { id },
      data: { name, licensePlate, identifier, active }
    });

    res.json({ success: true, data: vehicle });
  } catch (error) {
    logger.error('[DELIVERABLES] Error updating vehicle:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function deleteDeliverableVehicle(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const organizationId = req.orgId;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    await prisma.deliverableVehicle.delete({
      where: { id }
    });

    res.json({ success: true });
  } catch (error) {
    logger.error('[DELIVERABLES] Error deleting vehicle:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getDailyReviews(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { date, vehicleId } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const where: Record<string, unknown> = { organizationId };
    if (vehicleId) where.vehicleId = vehicleId as string;
    if (date) {
      const reviewDate = new Date(date as string);
      where.reviewDate = reviewDate;
    }

    const reviews = await prisma.dailyReview.findMany({
      where,
      include: { DeliverableVehicle: true },
      orderBy: { reviewDate: 'desc' }
    });

    res.json({ success: true, data: reviews });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching reviews:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function createDailyReview(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const {
      vehicleId,
      reviewDate,
      fileUploaded,
      fileSizeStatus,
      stabilityStatus,
      eventsStatus,
      gpsStatus,
      rotativeStatus,
      canStatus,
      incidentsText,
      actionsText
    } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    if (!vehicleId || !reviewDate) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const overallStatus = calculateOverallStatus(
      fileUploaded || DeliverableStatus.REVISAR,
      fileSizeStatus || DeliverableStatus.REVISAR,
      stabilityStatus || DeliverableStatus.REVISAR,
      eventsStatus || DeliverableStatus.REVISAR,
      gpsStatus || DeliverableStatus.REVISAR,
      rotativeStatus || DeliverableStatus.REVISAR,
      canStatus || DeliverableStatus.REVISAR
    );

    const review = await prisma.dailyReview.upsert({
      where: {
        vehicleId_reviewDate: {
          vehicleId,
          reviewDate: new Date(reviewDate)
        }
      },
        create: {
        vehicleId,
        reviewDate: new Date(reviewDate),
        organizationId,
        fileUploaded: fileUploaded || DeliverableStatus.REVISAR,
        fileSizeStatus: fileSizeStatus || DeliverableStatus.REVISAR,
        stabilityStatus: stabilityStatus || DeliverableStatus.REVISAR,
        eventsStatus: eventsStatus || DeliverableStatus.REVISAR,
        gpsStatus: gpsStatus || DeliverableStatus.REVISAR,
        rotativeStatus: rotativeStatus || DeliverableStatus.REVISAR,
        canStatus: canStatus || DeliverableStatus.REVISAR,
        overallStatus,
        incidentsText,
        actionsText,
        reviewedBy: req.user?.id,
        reviewedAt: new Date(),
        updatedAt: new Date(),
        createdAt: new Date()
      },
      update: {
        fileUploaded: fileUploaded || DeliverableStatus.REVISAR,
        fileSizeStatus: fileSizeStatus || DeliverableStatus.REVISAR,
        stabilityStatus: stabilityStatus || DeliverableStatus.REVISAR,
        eventsStatus: eventsStatus || DeliverableStatus.REVISAR,
        gpsStatus: gpsStatus || DeliverableStatus.REVISAR,
        rotativeStatus: rotativeStatus || DeliverableStatus.REVISAR,
        canStatus: canStatus || DeliverableStatus.REVISAR,
        overallStatus,
        incidentsText,
        actionsText,
        reviewedBy: req.user?.id,
        reviewedAt: new Date(),
        updatedAt: new Date()
      },
      include: { DeliverableVehicle: true }
    });

    logger.info('[DELIVERABLES] Created/updated review for vehicle:', vehicleId);
    res.json({ success: true, data: review });
  } catch (error) {
    logger.error('[DELIVERABLES] Error creating review:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getDashboard(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { date } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const reviewDate = date ? new Date(date as string) : new Date();
    reviewDate.setHours(0, 0, 0, 0);

    const vehicles = await prisma.deliverableVehicle.findMany({
      where: { organizationId, active: true },
      include: {
        dailyReviews: {
          where: { reviewDate },
          take: 1
        }
      },
      orderBy: { name: 'asc' }
    });

    const totalVehicles = vehicles.length;
    const reviewsToday = vehicles.filter(v => v.dailyReviews.length > 0);
    const okCount = reviewsToday.filter(v => v.dailyReviews[0]?.overallStatus === DeliverableStatus.OK).length;
    const revisarCount = reviewsToday.filter(v => v.dailyReviews[0]?.overallStatus === DeliverableStatus.REVISAR).length;
    const errorCount = reviewsToday.filter(v => v.dailyReviews[0]?.overallStatus === DeliverableStatus.ERROR).length;
    const pendingCount = totalVehicles - reviewsToday.length;

    const openIncidents = await prisma.incident.count({
      where: { organizationId, status: IncidentStatus.OPEN }
    });

    const now = new Date();
    const deadline = new Date(reviewDate);
    deadline.setHours(13, 0, 0, 0);
    const isDeadlinePassed = now > deadline;
    const isToday = reviewDate.toDateString() === new Date().toDateString();

    res.json({
      success: true,
      data: {
        totalVehicles,
        okCount,
        revisarCount,
        errorCount,
        pendingCount,
        openIncidents,
        isDeadlinePassed: isToday ? isDeadlinePassed : false,
        deadlineTime: '13:00',
        vehicles: vehicles.map(v => ({
          id: v.id,
          name: v.name,
          licensePlate: v.licensePlate,
          identifier: v.identifier,
          active: v.active,
          review: v.dailyReviews[0] || null
        }))
      }
    });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching dashboard:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getIncidents(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { vehicleId, status, startDate, endDate } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const where: Record<string, unknown> = { organizationId };
    if (vehicleId) where.vehicleId = vehicleId as string;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) (where.date as Record<string, Date>).gte = new Date(startDate as string);
      if (endDate) (where.date as Record<string, Date>).lte = new Date(endDate as string);
    }

    const incidents = await prisma.incident.findMany({
      where,
      include: { DeliverableVehicle: true },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: incidents });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching incidents:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function createIncident(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { vehicleId, date, severity, description, action, status = IncidentStatus.OPEN } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    if (!vehicleId || !date || !severity || !description) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const incident = await prisma.incident.create({
      data: {
        vehicleId,
        date: new Date(date),
        severity,
        description,
        action,
        status,
        organizationId,
        updatedAt: new Date(),
        createdAt: new Date()
      },
      include: { DeliverableVehicle: true }
    });

    logger.info('[DELIVERABLES] Created incident:', incident.id);
    res.json({ success: true, data: incident });
  } catch (error) {
    logger.error('[DELIVERABLES] Error creating incident:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function updateIncident(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { id } = req.params;
    const { severity, description, action, status } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const updateData: Record<string, unknown> = {};
    if (severity) updateData.severity = severity;
    if (description) updateData.description = description;
    if (action) updateData.action = action;
    if (status) {
      updateData.status = status;
      if (status === IncidentStatus.CLOSED) {
        updateData.closedAt = new Date();
        updateData.closedBy = req.user?.id;
      }
    }

    const incident = await prisma.incident.update({
      where: { id },
      data: updateData,
      include: { DeliverableVehicle: true }
    });

    res.json({ success: true, data: incident });
  } catch (error) {
    logger.error('[DELIVERABLES] Error updating incident:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getWeeklyReport(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { weekStartDate } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const start = weekStartDate 
      ? new Date(weekStartDate as string)
      : new Date();
    start.setDate(start.getDate() - start.getDay() + 1);
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const existingReport = await prisma.weeklyReport.findUnique({
      where: { organizationId_weekStartDate: { organizationId, weekStartDate: start } }
    });

    if (existingReport) {
      return res.json({ success: true, data: existingReport });
    }

    const dailyReviews = await prisma.dailyReview.findMany({
      where: {
        organizationId,
        reviewDate: { gte: start, lte: end }
      },
      include: { DeliverableVehicle: true }
    });

    const incidents = await prisma.incident.findMany({
      where: {
        organizationId,
        date: { gte: start, lte: end }
      }
    });

    const totalReviews = dailyReviews.length;
    const okDays = dailyReviews.filter(r => r.overallStatus === DeliverableStatus.OK).length;
    const errorDays = dailyReviews.filter(r => r.overallStatus === DeliverableStatus.ERROR).length;

    const openIncidents = incidents.filter(i => i.status !== IncidentStatus.CLOSED);
    const closedIncidents = incidents.filter(i => i.status === IncidentStatus.CLOSED);

    const vehiclesWithIssues = dailyReviews
      .filter(r => r.overallStatus !== DeliverableStatus.OK)
      .map(r => r.DeliverableVehicle.name)
      .filter((v, i, a) => a.indexOf(v) === i);

    const report = await prisma.weeklyReport.create({
      data: {
        organizationId,
        weekStartDate: start,
        weekEndDate: end,
        workSummary: `${totalReviews} revisiones realizadas. ${okDays} días OK, ${errorDays} días con errores.`,
        incidentsSummary: `${incidents.length} incidencias detectadas. ${openIncidents.length} abiertas, ${closedIncidents.length} cerradas.`,
        openIncidents: openIncidents.length > 0 
          ? openIncidents.map(i => i.description).join('; ')
          : 'Sin incidencias abiertas',
        workPlan: vehiclesWithIssues.length > 0 
          ? `Revisar vehículos con problemas: ${vehiclesWithIssues.join(', ')}`
          : 'Continuar con operativa normal',
        generatedBy: req.user?.id
      } as any
    });

    res.json({ success: true, data: report });
  } catch (error) {
    logger.error('[DELIVERABLES] Error generating weekly report:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function generateDailyReport(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { date } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const reviewDate = date ? new Date(date as string) : new Date();
    reviewDate.setHours(0, 0, 0, 0);

    const reviews = await prisma.dailyReview.findMany({
      where: { organizationId, reviewDate },
      include: { DeliverableVehicle: true },
      orderBy: { overallStatus: 'asc' }
    });

    const totalVehicles = await prisma.deliverableVehicle.count({
      where: { organizationId, active: true }
    });

    const okVehicles = reviews.filter(r => r.overallStatus === DeliverableStatus.OK);
    const revisarVehicles = reviews.filter(r => r.overallStatus === DeliverableStatus.REVISAR);
    const errorVehicles = reviews.filter(r => r.overallStatus === DeliverableStatus.ERROR);
    const pendingVehicles = totalVehicles - reviews.length;

    let reportText = `# Informe Diario - ${reviewDate.toLocaleDateString('es-ES')}\n\n`;
    reportText += `## Resumen\n`;
    reportText += `- Total vehículos: ${totalVehicles}\n`;
    reportText += `- Revisados: ${reviews.length}\n`;
    reportText += `- Pendientes: ${pendingVehicles}\n`;
    reportText += `- OK: ${okVehicles.length}\n`;
    reportText += `- Revisar: ${revisarVehicles.length}\n`;
    reportText += `- Error: ${errorVehicles.length}\n\n`;

    if (errorVehicles.length > 0) {
      reportText += `## Vehículos con Error\n`;
      errorVehicles.forEach(r => {
        reportText += `- ${r.DeliverableVehicle.name}: ${r.incidentsText || 'Sin detalles'}\n`;
      });
      reportText += '\n';
    }

    if (revisarVehicles.length > 0) {
      reportText += `## Vehículos a Revisar\n`;
        revisarVehicles.forEach(r => {
        reportText += `- ${r.DeliverableVehicle.name}: ${r.incidentsText || 'Sin detalles'}\n`;
      });
      reportText += '\n';
    }

    if (okVehicles.length > 0) {
      reportText += `## Vehículos OK\n`;
      okVehicles.forEach(r => {
        reportText += `- ${r.DeliverableVehicle.name}\n`;
      });
    }

    res.json({ 
      success: true, 
      data: {
        date: reviewDate,
        totalVehicles,
        reviewedCount: reviews.length,
        pendingCount: pendingVehicles,
        okCount: okVehicles.length,
        revisarCount: revisarVehicles.length,
        errorCount: errorVehicles.length,
        reportText
      }
    });
  } catch (error) {
    logger.error('[DELIVERABLES] Error generating daily report:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getWeeklyReportWithDates(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const reports = await prisma.weeklyReport.findMany({
      where: { organizationId },
      orderBy: { weekStartDate: 'desc' },
      take: 12
    });

    res.json({ success: true, data: reports });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching weekly reports:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function updateWeeklyReport(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { id } = req.params;
    const { workSummary, incidentsSummary, openIncidents, workPlan } = req.body;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const report = await prisma.weeklyReport.update({
      where: { id },
      data: { workSummary, incidentsSummary, openIncidents, workPlan }
    });

    res.json({ success: true, data: report });
  } catch (error) {
    logger.error('[DELIVERABLES] Error updating weekly report:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function getVehicleHistory(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;
    const { vehicleId, startDate, endDate } = req.query;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const where: Record<string, unknown> = { organizationId, vehicleId: vehicleId as string };
    
    if (startDate || endDate) {
      where.reviewDate = {};
      if (startDate) (where.reviewDate as Record<string, Date>).gte = new Date(startDate as string);
      if (endDate) (where.reviewDate as Record<string, Date>).lte = new Date(endDate as string);
    }

    const reviews = await prisma.dailyReview.findMany({
      where,
      orderBy: { reviewDate: 'desc' }
    });

    const incidents = await prisma.incident.findMany({
      where: {
        organizationId,
        vehicleId: vehicleId as string
      },
      orderBy: { date: 'desc' }
    });

    res.json({ success: true, data: { reviews, incidents } });
  } catch (error) {
    logger.error('[DELIVERABLES] Error fetching vehicle history:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}

export async function syncVehiclesFromFleet(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const fleetVehicles = await prisma.vehicle.findMany({
      where: { organizationId, active: true },
      select: { id: true, name: true, licensePlate: true, identifier: true }
    });

    let synced = 0;
    let created = 0;

    for (const v of fleetVehicles) {
      const existing = await prisma.deliverableVehicle.findUnique({
        where: { identifier_organizationId: { identifier: v.identifier, organizationId } }
      });

      if (existing) {
        if (existing.name !== v.name || existing.licensePlate !== v.licensePlate) {
          await prisma.deliverableVehicle.update({
            where: { id: existing.id },
            data: { name: v.name, licensePlate: v.licensePlate }
          });
          synced++;
        }
      } else {
        await prisma.deliverableVehicle.create({
          data: {
            name: v.name,
            licensePlate: v.licensePlate,
            identifier: v.identifier,
            organizationId,
            active: true
          } as any
        } as any);
        created++;
      }
    }

    logger.info('[DELIVERABLES] Synced vehicles:', { synced, created });
    res.json({ success: true, data: { synced, created, total: fleetVehicles.length } });
  } catch (error) {
    logger.error('[DELIVERABLES] Error syncing vehicles:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}
