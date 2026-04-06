import { apiService } from '../services/api';

export const deliverablesApi = {
  getVehicles: () => apiService.get('/api/deliverables/vehicles'),
  
  createVehicle: (data: { name: string; licensePlate: string; identifier: string }) =>
    apiService.post('/api/deliverables/vehicles', data),
  
  updateVehicle: (id: string, data: { name?: string; licensePlate?: string; identifier?: string; active?: boolean }) =>
    apiService.put(`/api/deliverables/vehicles/${id}`, data),
  
  deleteVehicle: (id: string) => apiService.delete(`/api/deliverables/vehicles/${id}`),
  
  getReviews: (params?: Record<string, string>) =>
    apiService.get('/api/deliverables/reviews', { params }),
  
  createReview: (data: {
    vehicleId: string;
    reviewDate: string;
    fileUploaded?: 'OK' | 'REVISAR' | 'ERROR';
    fileSizeStatus?: 'OK' | 'REVISAR' | 'ERROR';
    stabilityStatus?: 'OK' | 'REVISAR' | 'ERROR';
    eventsStatus?: 'OK' | 'REVISAR' | 'ERROR';
    gpsStatus?: 'OK' | 'REVISAR' | 'ERROR';
    rotativeStatus?: 'OK' | 'REVISAR' | 'ERROR';
    canStatus?: 'OK' | 'REVISAR' | 'ERROR';
    incidentsText?: string;
    actionsText?: string;
  }) => apiService.post('/api/deliverables/reviews', data),
  
  getDashboard: (params?: Record<string, string>) => 
    apiService.get('/api/deliverables/dashboard', { params: params || {} }),
  
  getIncidents: (params?: Record<string, string>) =>
    apiService.get('/api/deliverables/incidents', { params }),
  
  createIncident: (data: {
    vehicleId: string;
    date: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    description: string;
    action?: string;
    status?: 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
  }) => apiService.post('/api/deliverables/incidents', data),
  
  updateIncident: (id: string, data: {
    severity?: string;
    description?: string;
    action?: string;
    status?: string;
  }) => apiService.put(`/api/deliverables/incidents/${id}`, data),
  
  getWeeklyReport: (params?: Record<string, string>) =>
    apiService.get('/api/deliverables/weekly-report', { params: params || {} }),
  
  getWeeklyReports: () => apiService.get('/api/deliverables/weekly-reports'),
  
  updateWeeklyReport: (id: string, data: { workSummary?: string; incidentsSummary?: string; openIncidents?: string; workPlan?: string }) =>
    apiService.put(`/api/deliverables/weekly-report/${id}`, data),
  
  getDailyReport: (params?: Record<string, string>) => 
    apiService.get('/api/deliverables/daily-report', { params: params || {} }),
  
  getVehicleHistory: (vehicleId: string, params?: Record<string, string>) =>
    apiService.get(`/api/deliverables/vehicle-history/${vehicleId}`, { params }),
  
  syncVehicles: () => apiService.post('/api/deliverables/sync-vehicles'),
};
