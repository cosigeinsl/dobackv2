import { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { IncidentSeverity, IncidentStatus } from '@prisma/client';
import { deliverablesService } from '../services/DeliverablesService';

export async function getDeliverableVehicles(req: Request, res: Response) {
  try {
    const organizationId = req.orgId;

    if (!organizationId) {
      return res.status(401).json({ success: false, error: 'Organization required' });
    }

    const vehicles = await deliverablesService.getDeliverableVehicles(organizationId);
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

    const result = await deliverablesService.createDeliverableVehicle({
      name, licensePlate, identifier, organizationId, active
    });

    if (result.conflict) {
      return res.status(409).json({ success: false, error: 'Vehicle already exists' });
    }

    res.json({ success: true, data: result.vehicle });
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

    const vehicle = await deliverablesService.updateDeliverableVehicle({
      id, name, licensePlate, identifier, active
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

    await deliverablesService.deleteDeliverableVehicle(id);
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

    const reviews = await deliverablesService.getDailyReviews({
      organizationId,
      vehicleId: vehicleId as string | undefined,
      date: date as string | undefined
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

    const review = await deliverablesService.createDailyReview({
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
      userId: req.user?.id
    });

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

    const data = await deliverablesService.getDashboard({
      organizationId,
      date: date as string | undefined
    });

    res.json({ success: true, data });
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

    const incidents = await deliverablesService.getIncidents({
      organizationId,
      vehicleId: vehicleId as string | undefined,
      status: status as string | undefined,
      startDate: startDate as string | undefined,
      endDate: endDate as string | undefined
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

    const incident = await deliverablesService.createIncident({
      organizationId, vehicleId, date, severity: severity as IncidentSeverity, description, action, status
    });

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

    const incident = await deliverablesService.updateIncident({
      id, organizationId, severity: severity as IncidentSeverity | undefined, description, action, status, userId: req.user?.id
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

    const report = await deliverablesService.getWeeklyReport({
      organizationId,
      weekStartDate: weekStartDate as string | undefined,
      userId: req.user?.id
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

    const data = await deliverablesService.generateDailyReport({
      organizationId,
      date: date as string | undefined
    });

    res.json({ success: true, data });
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

    const reports = await deliverablesService.getWeeklyReportWithDates(organizationId);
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

    const report = await deliverablesService.updateWeeklyReport({
      id, organizationId, workSummary, incidentsSummary, openIncidents, workPlan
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

    const data = await deliverablesService.getVehicleHistory({
      organizationId,
      vehicleId: vehicleId as string,
      startDate: startDate as string | undefined,
      endDate: endDate as string | undefined
    });

    res.json({ success: true, data });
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

    const data = await deliverablesService.syncVehiclesFromFleet(organizationId);
    res.json({ success: true, data });
  } catch (error) {
    logger.error('[DELIVERABLES] Error syncing vehicles:', error);
    res.status(500).json({ success: false, error: 'Internal error' });
  }
}
