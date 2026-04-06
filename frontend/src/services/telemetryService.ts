import { useTelemetryStore } from '../store/telemetryStore';
import { TelemetryData } from '../types';
import { apiService } from './api';
import { logger } from '../utils/logger';
import { API_CONFIG } from '../config/api';
class TelemetryService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectTimeout = 1000; // 1 segundo inicial

  connect(vehicleId: number) {
    if (this.ws) {
      this.ws.close();
    }

    try {
      this.ws = new WebSocket(`${API_CONFIG.WS_BASE_URL}/telemetry/${vehicleId}`);

      this.ws.onopen = () => {
        logger.info('WebSocket connection established');
        this.reconnectAttempts = 0;
        this.reconnectTimeout = 1000;
      };

      this.ws.onmessage = (event) => {
        try {
          const data: TelemetryData = JSON.parse(event.data);
          useTelemetryStore.getState().addTelemetryData(data);
        } catch (error) {
          logger.error('Error parsing telemetry data:', error);
          useTelemetryStore.getState().setError('Error processing telemetry data');
        }
      };

      this.ws.onclose = () => {
        logger.info('WebSocket connection closed');
        this.attemptReconnect(vehicleId);
      };

      this.ws.onerror = (error) => {
        logger.error('WebSocket error:', error);
        useTelemetryStore.getState().setError('WebSocket connection error');
      };
    } catch (error) {
      logger.error('Error establishing WebSocket connection:', error);
      useTelemetryStore.getState().setError('Failed to establish WebSocket connection');
      this.attemptReconnect(vehicleId);
    }
  }

  private attemptReconnect(vehicleId: number) {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      logger.info(`Attempting to reconnect (${this.reconnectAttempts + 1}/${this.maxReconnectAttempts})`);
      setTimeout(() => {
        this.reconnectAttempts++;
        this.reconnectTimeout *= 2; // Exponential backoff
        this.connect(vehicleId);
      }, this.reconnectTimeout);
    } else {
      logger.error('Max reconnection attempts reached');
      useTelemetryStore.getState().setError('Unable to establish connection after multiple attempts');
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  // API Methods
  async getCurrent(vehicleId: number): Promise<TelemetryData> {
    const res = await apiService.get<TelemetryData>(`/telemetry/current?vehicle_id=${vehicleId}`);
    return (res as { data: TelemetryData }).data;
  }

  async getHistory(vehicleId: number, startDate?: Date, endDate?: Date): Promise<TelemetryData[]> {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate.toISOString());
    if (endDate) params.append('end_date', endDate.toISOString());
    const res = await apiService.get<TelemetryData[]>(`/telemetry/history?vehicle_id=${vehicleId}&${params.toString()}`);
    return (res as { data: TelemetryData[] }).data;
  }

  async upload(data: Partial<TelemetryData>): Promise<TelemetryData> {
    const res = await apiService.post<TelemetryData>('/telemetry/upload', data);
    return (res as { data: TelemetryData }).data;
  }
}

export const telemetryService = new TelemetryService(); 