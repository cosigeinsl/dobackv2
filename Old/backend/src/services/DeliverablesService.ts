import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { DeliverableStatus, IncidentSeverity, IncidentStatus } from '@prisma/client';

export function calculateOverallStatus(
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

export interface CreateDeliverableVehicleParams {
  name: string;
  licensePlate: string;
  identifier: string;
  organizationId: string;
  active?: boolean;
}

export interface UpdateDeliverableVehicleParams {
  id: string;
  name?: string;
  licensePlate?: string;
  identifier?: string;
  active?: boolean;
}

export interface GetDailyReviewsParams {
  organizationId: string;
  vehicleId?: string;
  date?: string;
}

export interface CreateDailyReviewParams {
  organizationId: string;
  vehicleId: string;
  reviewDate: string;
  fileUploaded?: DeliverableStatus;
  fileSizeStatus?: DeliverableStatus;
  stabilityStatus?: DeliverableStatus;
  eventsStatus?: DeliverableStatus;
  gpsStatus?: DeliverableStatus;
  rotativeStatus?: DeliverableStatus;
  canStatus?: DeliverableStatus;
  incidentsText?: string;
  actionsText?: string;
  userId?: string;
}

export interface GetDashboardParams {
  organizationId: string;
  date?: string;
}

export interface GetIncidentsParams {
  organizationId: string;
  vehicleId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}

export interface CreateIncidentParams {
  organizationId: string;
  vehicleId: string;
  date: string;
  severity: IncidentSeverity;
  description: string;
  action?: string;
  status?: IncidentStatus;
}

export interface UpdateIncidentParams {
  id: string;
  organizationId: string;
  severity?: IncidentSeverity;
  description?: string;
  action?: string;
  status?: IncidentStatus;
  userId?: string;
}

export interface GetWeeklyReportParams {
  organizationId: string;
  weekStartDate?: string;
  userId?: string;
}

export interface GenerateDailyReportParams {
  organizationId: string;
  date?: string;
}

export interface UpdateWeeklyReportParams {
  id: string;
  organizationId: string;
  workSummary?: string;
  incidentsSummary?: string;
  openIncidents?: string;
  workPlan?: string;
}

export interface GetVehicleHistoryParams {
  organizationId: string;
  vehicleId: string;
  startDate?: string;
  endDate?: string;
}

export class DeliverablesService {
  async getDeliverableVehicles(organizationId: string) {
    const vehicles = await prisma.deliverableVehicle.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' }
    });
    return vehicles;
  }

  async createDeliverableVehicle(params: CreateDeliverableVehicleParams) {
    const { name, licensePlate, identifier, organizationId, active = true } = params;

    const existing = await prisma.deliverableVehicle.findUnique({
      where: { identifier_organizationId: { identifier, organizationId } }
    });

    if (existing) {
      return { conflict: true, vehicle: null };
    }

    const vehicle = await prisma.deliverableVehicle.create({
      data: { name, licensePlate, identifier, organizationId, active }
    });

    logger.info('[DELIVERABLES] Created vehicle:', vehicle.id);
    return { conflict: false, vehicle };
  }

  async updateDeliverableVehicle(params: UpdateDeliverableVehicleParams) {
    const { id, name, licensePlate, identifier, active } = params;

    const vehicle = await prisma.deliverableVehicle.update({
      where: { id },
      data: { name, licensePlate, identifier, active }
    });

    return vehicle;
  }

  async deleteDeliverableVehicle(id: string) {
    await prisma.deliverableVehicle.delete({
      where: { id }
    });
  }

  async getDailyReviews(params: GetDailyReviewsParams) {
    const { organizationId, vehicleId, date } = params;

    const where: Record<string, unknown> = { organizationId };
    if (vehicleId) where.vehicleId = vehicleId;
    if (date) {
      const reviewDate = new Date(date);
      where.reviewDate = reviewDate;
    }

    const reviews = await prisma.dailyReview.findMany({
      where,
      include: { DeliverableVehicle: true },
      orderBy: { reviewDate: 'desc' }
    });

    return reviews;
  }

  async createDailyReview(params: CreateDailyReviewParams) {
    const {
      organizationId,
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
      actionsText,
      userId
    } = params;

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
        reviewedBy: userId,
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
        reviewedBy: userId,
        reviewedAt: new Date(),
        updatedAt: new Date()
      },
      include: { DeliverableVehicle: true }
    });

    logger.info('[DELIVERABLES] Created/updated review for vehicle:', vehicleId);
    return review;
  }

  async getDashboard(params: GetDashboardParams) {
    const { organizationId, date } = params;

    const reviewDate = date ? new Date(date) : new Date();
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

    return {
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
    };
  }

  async getIncidents(params: GetIncidentsParams) {
    const { organizationId, vehicleId, status, startDate, endDate } = params;

    const where: Record<string, unknown> = { organizationId };
    if (vehicleId) where.vehicleId = vehicleId;
    if (status) where.status = status;
    if (startDate || endDate) {
      where.date = {};
      if (startDate) (where.date as Record<string, Date>).gte = new Date(startDate);
      if (endDate) (where.date as Record<string, Date>).lte = new Date(endDate);
    }

    const incidents = await prisma.incident.findMany({
      where,
      include: { DeliverableVehicle: true },
      orderBy: { createdAt: 'desc' }
    });

    return incidents;
  }

  async createIncident(params: CreateIncidentParams) {
    const { organizationId, vehicleId, date, severity, description, action, status = IncidentStatus.OPEN } = params;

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
    return incident;
  }

  async updateIncident(params: UpdateIncidentParams) {
    const { id, severity, description, action, status, userId } = params;

    const updateData: Record<string, unknown> = {};
    if (severity) updateData.severity = severity;
    if (description) updateData.description = description;
    if (action) updateData.action = action;
    if (status) {
      updateData.status = status;
      if (status === IncidentStatus.CLOSED) {
        updateData.closedAt = new Date();
        updateData.closedBy = userId;
      }
    }

    const incident = await prisma.incident.update({
      where: { id },
      data: updateData,
      include: { DeliverableVehicle: true }
    });

    return incident;
  }

  async getWeeklyReport(params: GetWeeklyReportParams) {
    const { organizationId, weekStartDate, userId } = params;

    const start = weekStartDate
      ? new Date(weekStartDate)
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
      return existingReport;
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
        generatedBy: userId
      } as any
    });

    return report;
  }

  async generateDailyReport(params: GenerateDailyReportParams) {
    const { organizationId, date } = params;

    const reviewDate = date ? new Date(date) : new Date();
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

    return {
      date: reviewDate,
      totalVehicles,
      reviewedCount: reviews.length,
      pendingCount: pendingVehicles,
      okCount: okVehicles.length,
      revisarCount: revisarVehicles.length,
      errorCount: errorVehicles.length,
      reportText
    };
  }

  async getWeeklyReportWithDates(organizationId: string) {
    const reports = await prisma.weeklyReport.findMany({
      where: { organizationId },
      orderBy: { weekStartDate: 'desc' },
      take: 12
    });

    return reports;
  }

  async updateWeeklyReport(params: UpdateWeeklyReportParams) {
    const { id, workSummary, incidentsSummary, openIncidents, workPlan } = params;

    const report = await prisma.weeklyReport.update({
      where: { id },
      data: { workSummary, incidentsSummary, openIncidents, workPlan }
    });

    return report;
  }

  async getVehicleHistory(params: GetVehicleHistoryParams) {
    const { organizationId, vehicleId, startDate, endDate } = params;

    const where: Record<string, unknown> = { organizationId, vehicleId };

    if (startDate || endDate) {
      where.reviewDate = {};
      if (startDate) (where.reviewDate as Record<string, Date>).gte = new Date(startDate);
      if (endDate) (where.reviewDate as Record<string, Date>).lte = new Date(endDate);
    }

    const reviews = await prisma.dailyReview.findMany({
      where,
      orderBy: { reviewDate: 'desc' }
    });

    const incidents = await prisma.incident.findMany({
      where: {
        organizationId,
        vehicleId
      },
      orderBy: { date: 'desc' }
    });

    return { reviews, incidents };
  }

  async syncVehiclesFromFleet(organizationId: string) {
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
    return { synced, created, total: fleetVehicles.length };
  }
}

export const deliverablesService = new DeliverablesService();
