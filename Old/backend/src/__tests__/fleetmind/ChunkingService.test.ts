import { chunkRecord } from '../../services/fleetmind/ChunkingService';
import type { SourceTable } from '../../types/fleetmind';

describe('ChunkingService', () => {
    const orgId = 'org-test-1';

    describe('AdvancedVehicleKPI', () => {
        it('should format KPI record with all fields', () => {
            const record = {
                id: 'kpi-1',
                vehicleId: 'v-1',
                date: new Date('2026-03-29'),
                distanciaRecorrida: 150,
                tiempoEnMovimiento: 480,
                tiempoEnParque: 120,
                eventosCriticos: 2,
                maxVelocidadAlcanzada: 120,
                velocidadPromedio: 65
            };

            const chunk = chunkRecord('AdvancedVehicleKPI', record, orgId);

            expect(chunk.sourceTable).toBe('AdvancedVehicleKPI');
            expect(chunk.sourceId).toBe('kpi-1');
            expect(chunk.organizationId).toBe(orgId);
            expect(chunk.chunkIndex).toBe(0);
            expect(chunk.content).toContain('Distance: 150 km');
            expect(chunk.content).toContain('Critical events: 2');
            expect(chunk.content).toContain('Max speed: 120 km/h');
        });

        it('should handle null optional fields gracefully', () => {
            const record = { id: 'kpi-2', vehicleId: 'v-2', date: new Date() };
            const chunk = chunkRecord('AdvancedVehicleKPI', record, orgId);

            expect(chunk.content).not.toContain('null');
            expect(chunk.content).not.toContain('undefined');
            expect(chunk.sourceId).toBe('kpi-2');
        });
    });

    describe('stability_events', () => {
        it('should format stability event', () => {
            const record = {
                id: 'evt-1',
                type: 'LATERAL_EXCESS',
                severity: 'GRAVE',
                speed: 85,
                lateral_accel: 0.45,
                timestamp: new Date('2026-03-29T10:30:00Z')
            };

            const chunk = chunkRecord('stability_events', record, orgId);

            expect(chunk.content).toContain('LATERAL_EXCESS');
            expect(chunk.content).toContain('GRAVE');
            expect(chunk.content).toContain('85 km/h');
            expect(chunk.metadata).toHaveProperty('severity', 'GRAVE');
        });
    });

    describe('SpeedViolation', () => {
        it('should format speed violation', () => {
            const record = {
                id: 'sv-1',
                violationType: 'GRAVE',
                speed: 130,
                speedLimit: 100,
                excess: 30,
                roadType: 'URBAN',
                rotativoOn: true,
                timestamp: new Date()
            };

            const chunk = chunkRecord('SpeedViolation', record, orgId);

            expect(chunk.content).toContain('130 km/h');
            expect(chunk.content).toContain('Limit: 100 km/h');
            expect(chunk.content).toContain('Emergency lights: on');
        });
    });

    describe('MaintenanceRecord', () => {
        it('should format maintenance record', () => {
            const record = {
                id: 'mr-1',
                tipo: 'CORRECTIVE',
                descripcion: 'Frenos delanteros reemplazados',
                fecha: new Date('2026-03-15'),
                estado: 'COMPLETED',
                prioridad: 'HIGH',
                kilometraje: 45000,
                costo: 350.50,
                notas: 'Pastillas y discos nuevos'
            };

            const chunk = chunkRecord('MaintenanceRecord', record, orgId);

            expect(chunk.content).toContain('CORRECTIVE');
            expect(chunk.content).toContain('Frenos delanteros');
            expect(chunk.content).toContain('HIGH');
            expect(chunk.content).toContain('45000 km');
        });
    });

    describe('all source tables', () => {
        const tables: SourceTable[] = [
            'AdvancedVehicleKPI', 'stability_events', 'SpeedViolation',
            'SugerenciaIA', 'MaintenanceRecord', 'evaluations'
        ];

        it.each(tables)('should produce deterministic output for %s', (table) => {
            const record = { id: `test-${table}`, organizationId: orgId };
            const chunk1 = chunkRecord(table, record, orgId);
            const chunk2 = chunkRecord(table, record, orgId);

            expect(chunk1.content).toBe(chunk2.content);
            expect(chunk1.sourceId).toBe(chunk2.sourceId);
        });
    });
});
