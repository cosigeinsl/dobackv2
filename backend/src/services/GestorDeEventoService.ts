
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
// Puedes importar servicios de notificación y comandos si existen

export interface EventoRecord {
    id: string;
    name?: string;
    type?: string;
    logicOperator?: string;
    EventCondition?: CondicionRecord[];
    conditions?: CondicionRecord[];
    condiciones?: CondicionRecord[];
    GestorDeEventoVehicle?: unknown[];
}

interface CondicionRecord {
    variable?: string;
    operator?: string;
    operador?: string;
    value?: number;
    valor?: number;
    value2?: number;
    union?: 'AND' | 'OR';
}

interface CrearEventoPayload {
    name?: string;
    nombre?: string;
    description?: string;
    descripcion?: string;
    tipo?: string;
    type?: string;
    autoEvaluate?: boolean;
    organizationId?: string;
    createdById?: string;
    condiciones?: Array<{ variable?: unknown; operator?: string; value?: string; value2?: string; unit?: string }>;
    vehiculos?: string[];
    variablesAMostrar?: unknown[];
    organization?: unknown;
    [key: string]: unknown;
}

interface ActualizarEventoPayload {
    name?: string;
    nombre?: string;
    description?: string;
    descripcion?: string;
    type?: string;
    status?: string;
    isPredefined?: boolean;
    autoEvaluate?: boolean;
    logicOperator?: string;
    vehicles?: string[];
    vehiculos?: string[];
    [key: string]: unknown;
}



export class GestorDeEventoService {
    async crearCondicion(data: Record<string, unknown>) {
        return prisma.gestorDeEvento.create({ data: data as Parameters<typeof prisma.gestorDeEvento.create>[0]['data'] });
    }

    async actualizarCondicion(id: string, data: Record<string, unknown>) {
        return prisma.gestorDeEvento.update({ where: { id }, data: data as Parameters<typeof prisma.gestorDeEvento.update>[0]['data'] });
    }

    async eliminarCondicion(id: string) {
        return prisma.gestorDeEvento.delete({ where: { id } });
    }

    async obtenerCondicion(id: string) {
        return prisma.gestorDeEvento.findUnique({ where: { id } });
    }

    async listarCondiciones(filtros: Record<string, unknown> = {}) {
        return prisma.gestorDeEvento.findMany({ where: filtros as Prisma.GestorDeEventoWhereInput });
    }

    async evaluarCondiciones(datos: Record<string, unknown>, vehiculoId: string, sesionId?: string) {
        const condiciones = await prisma.gestorDeEvento.findMany({
            where: {
                status: 'ACTIVE',
                OR: [
                    { GestorDeEventoVehicle: { some: { vehicleId: vehiculoId } } },
                    { GestorDeEventoVehicle: { none: {} } }
                ]
            },
            include: {
                EventCondition: true
            }
        });

        for (const condicion of condiciones) {
            const condicionRecord = condicion as unknown as EventoRecord;
            if (this.evaluarCondicion(condicionRecord, datos)) {
                await this.registrarEjecucion(condicionRecord, datos, vehiculoId, sesionId);
                await this.ejecutarAcciones(condicionRecord, datos);
            }
        }
    }

    /**
     * Evalúa automáticamente eventos con autoEvaluate=true al crear una sesión
     */
    async evaluarEventosAutomaticos(sessionId: string, vehiculoId: string, datos: Record<string, unknown>) {
        try {
            logger.info('Iniciando evaluación automática de eventos', { sessionId, vehiculoId });

            // Buscar eventos con autoEvaluate=true (simulamos el campo por ahora)
            const eventosAutomaticos = await prisma.gestorDeEvento.findMany({
                where: {
                    status: 'ACTIVE',
                    OR: [
                        { GestorDeEventoVehicle: { some: { vehicleId: vehiculoId } } },
                        { GestorDeEventoVehicle: { none: {} } }
                    ]
                },
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: true
                }
            });

            let eventosEvaluados = 0;
            let eventosTriggerados = 0;

            for (const evento of eventosAutomaticos) {
                // Por ahora, simulamos que todos los eventos tienen autoEvaluate=true
                // En el futuro, verificaremos: if (evento.autoEvaluate)
                const eventoRecord = evento as unknown as EventoRecord;
                if (this.evaluarCondicionesEvento(eventoRecord, datos)) {
                    await this.registrarEjecucionEvento(eventoRecord, datos, vehiculoId, sessionId);
                    await this.ejecutarAccionesEvento(eventoRecord, datos);
                    eventosTriggerados++;

                    logger.info('Evento automático triggerado', {
                        eventoId: eventoRecord.id,
                        eventoName: eventoRecord.name,
                        sessionId,
                        vehiculoId
                    });
                }
                eventosEvaluados++;
            }

            logger.info('Evaluación automática completada', {
                sessionId,
                vehiculoId,
                eventosEvaluados,
                eventosTriggerados
            });

            return {
                eventosEvaluados,
                eventosTriggerados
            };
        } catch (error) {
            logger.error('Error en evaluación automática de eventos', {
                error,
                sessionId,
                vehiculoId
            });
            throw error;
        }
    }

    /**
     * Evalúa las condiciones de un evento específico
     */
    evaluarCondicionesEvento(evento: EventoRecord, datos: Record<string, unknown>): boolean {
        try {
            const conditions = evento.EventCondition ?? evento.conditions ?? [];
            if (!conditions.length) {
                return false;
            }

            let resultado = true;
            const operadorLogico = evento.logicOperator || 'AND';

            for (const condicion of conditions) {
                const evaluacion = this.evaluarCondicionIndividual(condicion, datos);

                if (operadorLogico === 'AND') {
                    resultado = resultado && evaluacion;
                } else if (operadorLogico === 'OR') {
                    resultado = resultado || evaluacion;
                }
            }

            return resultado;
        } catch (error) {
            logger.error('Error evaluando condiciones del evento', {
                error,
                eventoId: evento.id
            });
            return false;
        }
    }

    /**
     * Evalúa una condición individual
     */
    evaluarCondicionIndividual(condicion: CondicionRecord, datos: Record<string, unknown>): boolean {
        const valor = datos[condicion.variable ?? ''];
        if (valor === undefined || valor === null) return false;

        const valorNum = valor as number;
        const val = condicion.value ?? 0;
        const val2 = condicion.value2 ?? val;
        switch (condicion.operator) {
            case 'GREATER_THAN':
                return valorNum > val;
            case 'LESS_THAN':
                return valorNum < val;
            case 'EQUALS':
                return valorNum === val;
            case 'GREATER_THAN_OR_EQUAL':
                return valorNum >= val;
            case 'LESS_THAN_OR_EQUAL':
                return valorNum <= val;
            case 'NOT_EQUALS':
                return valorNum !== val;
            case 'BETWEEN':
                return valorNum >= val && valorNum <= val2;
            default:
                logger.warn('Operador no reconocido', { operator: condicion.operator });
                return false;
        }
    }

    /**
     * Registra la ejecución de un evento
     */
    async registrarEjecucionEvento(evento: EventoRecord, datos: Record<string, unknown>, vehiculoId: string, sesionId?: string) {
        try {
            // Obtener la fecha real del evento desde los datos o desde la sesión
            let fechaRealEvento = new Date();

            // Si hay timestamp en los datos, usarlo
            if (datos.timestamp) {
                fechaRealEvento = new Date(datos.timestamp as string | number | Date);
            } else if (sesionId) {
                // Si no hay timestamp, obtener la fecha de la sesión
                const sesion = await prisma.session.findUnique({
                    where: { id: sesionId },
                    select: { startTime: true, endTime: true }
                });

                if (sesion) {
                    // Usar la fecha de inicio de la sesión como fecha del evento
                    fechaRealEvento = new Date(sesion.startTime);
                }
            }

            const ejecucion = await prisma.ejecucionEvento.create({
                data: {
                    GestorDeEvento: { connect: { id: evento.id } },
                    Vehicle: { connect: { id: vehiculoId } },
                    ...(sesionId ? { Session: { connect: { id: sesionId } } } : {}),
                    data: datos as Prisma.InputJsonValue,
                    displayData: {
                        eventName: evento.name,
                        eventType: evento.type,
                        triggeredBy: 'AUTO_EVALUATION',
                        timestamp: fechaRealEvento.toISOString(),
                        originalTimestamp: datos.timestamp || null
                    } as Prisma.InputJsonValue,
                    status: 'ACTIVE',
                    triggeredAt: fechaRealEvento,
                    updatedAt: new Date()
                }
            });

            logger.info('Ejecución de evento registrada con fecha real', {
                ejecucionId: ejecucion.id,
                eventoId: evento.id,
                vehiculoId,
                sesionId,
                fechaRealEvento: fechaRealEvento.toISOString()
            });

            return ejecucion;
        } catch (error) {
            logger.error('Error registrando ejecución de evento', {
                error,
                eventoId: evento.id,
                vehiculoId,
                sesionId
            });
            throw error;
        }
    }

    /**
     * Ejecuta las acciones de un evento
     */
    async ejecutarAccionesEvento(evento: EventoRecord, datos: Record<string, unknown>) {
        try {
            // Por ahora, solo registramos las acciones
            // En el futuro, podríamos ejecutar notificaciones, comandos, etc.

            logger.info('Ejecutando acciones del evento', {
                eventoId: evento.id,
                eventoName: evento.name,
                eventoType: evento.type,
                datos
            });

            // Aquí podríamos agregar lógica para:
            // - Enviar notificaciones
            // - Ejecutar comandos
            // - Crear alertas
            // - Etc.
        } catch (error) {
            logger.error('Error ejecutando acciones del evento', {
                error,
                eventoId: evento.id
            });
            throw error;
        }
    }

    // Métodos existentes (compatibilidad hacia atrás)
    evaluarCondicion(condicion: EventoRecord, datos: Record<string, unknown>): boolean {
        let resultado = true;
        let ultimaUnion: 'AND' | 'OR' | null = null;
        const condiciones = condicion.EventCondition ?? condicion.condiciones ?? [];
        for (const c of condiciones) {
            const evaluacion = this.evaluarExpresion(c, datos);
            if (ultimaUnion === 'AND') {
                resultado = resultado && evaluacion;
            } else if (ultimaUnion === 'OR') {
                resultado = resultado || evaluacion;
            } else {
                resultado = evaluacion;
            }
            ultimaUnion = c.union ?? null;
        }
        return resultado;
    }

    evaluarExpresion(cond: CondicionRecord, datos: Record<string, unknown>): boolean {
        const valor = datos[cond.variable ?? ''];
        if (valor === undefined) return false;
        const valorNum = valor as number;
        const v = cond.valor ?? 0;
        switch (cond.operador) {
            case '>':
                return valorNum > v;
            case '<':
                return valorNum < v;
            case '==':
                return valorNum === v;
            case '>=':
                return valorNum >= v;
            case '<=':
                return valorNum <= v;
            case '!=':
                return valorNum !== v;
            default:
                return false;
        }
    }

    async registrarEjecucion(condicion: EventoRecord, datos: Record<string, unknown>, vehiculoId: string, sesionId?: string) {
        await prisma.ejecucionEvento.create({
            data: {
                GestorDeEvento: { connect: { id: condicion.id } },
                Vehicle: { connect: { id: vehiculoId } },
                ...(sesionId ? { Session: { connect: { id: sesionId } } } : {}),
                data: datos as Prisma.InputJsonValue,
                displayData: {
                    condicionId: condicion.id,
                    triggeredBy: 'MANUAL_EVALUATION'
                } as Prisma.InputJsonValue,
                status: 'ACTIVE',
                updatedAt: new Date()
            }
        });
    }

    async ejecutarAcciones(condicion: EventoRecord, datos: Record<string, unknown>) {
        // Implementar acciones personalizadas
        logger.info('Ejecutando acciones para condición', { id: condicion.id });
    }

    // Métodos CRUD para gestión de eventos
    async crearEvento(data: CrearEventoPayload) {
        try {
            // Limpiar el objeto data para eliminar cualquier campo 'organization' que pueda causar conflictos
            const { organization, ...cleanData } = data;

            logger.info('Datos recibidos para crear evento:', JSON.stringify(cleanData, null, 2));

            // Mapeo de tipos del frontend a valores válidos del enum
            const mapTipoEvento = (
                tipo: string
            ): 'STABILITY' | 'CAN' | 'COMBINED' | 'GPS' | 'SYSTEM' | 'MAINTENANCE' | 'CUSTOM' => {
                const tipoUpper = tipo.toUpperCase();
                switch (tipoUpper) {
                    case 'TELEMETRIA':
                    case 'CAN':
                        return 'CAN';
                    case 'ESTABILIDAD':
                    case 'STABILITY':
                        return 'STABILITY';
                    case 'GPS':
                        return 'GPS';
                    case 'COMBINADO':
                    case 'COMBINED':
                        return 'COMBINED';
                    case 'SISTEMA':
                    case 'SYSTEM':
                        return 'SYSTEM';
                    case 'MANTENIMIENTO':
                    case 'MAINTENANCE':
                        return 'MAINTENANCE';
                    case 'PERSONALIZADO':
                    case 'CUSTOM':
                        return 'CUSTOM';
                    default:
                        logger.warn('Tipo de evento no reconocido, usando CAN por defecto:', tipo);
                        return 'CAN';
                }
            };

            // Extraer y mapear los datos del frontend
            const eventoData = {
                name: cleanData.name || cleanData.nombre || 'Sin nombre',
                description: cleanData.description || cleanData.descripcion || '',
                type: mapTipoEvento(cleanData.tipo || cleanData.type || 'CAN'),
                status: 'ACTIVE' as const,
                isPredefined: false,
                autoEvaluate: Boolean(cleanData.autoEvaluate),
                logicOperator: 'AND' as const,
                organizationId: cleanData.organizationId,
                createdById: cleanData.createdById
            };

            logger.info('Creando evento con datos mapeados:', eventoData);

            // Crear el evento principal
            const eventData = {
                name: eventoData.name,
                description: eventoData.description,
                type: eventoData.type,
                status: eventoData.status,
                isPredefined: eventoData.isPredefined,
                autoEvaluate: eventoData.autoEvaluate,
                logicOperator: eventoData.logicOperator,
                createdById: cleanData.createdById ?? '',
                organizationId: cleanData.organizationId ?? '',
                updatedAt: new Date()
            };

            const evento = await prisma.gestorDeEvento.create({
                data: eventData
            });

            logger.info('Evento creado exitosamente:', { id: evento.id });

            // Procesar condiciones si existen
            if (cleanData.condiciones && Array.isArray(cleanData.condiciones)) {
                logger.info('Procesando condiciones:', { count: cleanData.condiciones.length });

                for (const condicion of cleanData.condiciones) {
                    await prisma.eventCondition.create({
                        data: {
                            GestorDeEvento: { connect: { id: evento.id } },
                            type: 'STABILITY',
                            variable: String(condicion.variable || ''),
                            operator: (condicion.operator || 'GREATER_THAN') as import('@prisma/client').EventConditionOperator,
                            value: parseFloat(condicion.value || '0'),
                            value2: condicion.value2 ? parseFloat(condicion.value2) : undefined,
                            unit: condicion.unit ?? undefined,
                            updatedAt: new Date()
                        }
                    });
                }
            }

            // Procesar vehículos si existen
            if (cleanData.vehiculos && Array.isArray(cleanData.vehiculos)) {
                logger.info('Procesando vehículos:', { count: cleanData.vehiculos.length });

                for (const vid of cleanData.vehiculos) {
                    await prisma.gestorDeEventoVehicle.create({
                        data: {
                            GestorDeEvento: { connect: { id: evento.id } },
                            Vehicle: { connect: { id: vid } },
                            updatedAt: new Date()
                        }
                    });
                }
            }

            // Procesar variables a mostrar si existen
            if (cleanData.variablesAMostrar && Array.isArray(cleanData.variablesAMostrar)) {
                logger.info('Procesando variables visibles:', {
                    count: cleanData.variablesAMostrar.length
                });

                for (let i = 0; i < cleanData.variablesAMostrar.length; i++) {
                    await prisma.eventoVariableVisible.create({
                        data: {
                            GestorDeEvento: { connect: { id: evento.id } },
                            nombre: String(cleanData.variablesAMostrar[i]),
                            orden: i + 1,
                            updatedAt: new Date()
                        }
                    });
                }
            }

            logger.info('Evento completo creado exitosamente:', { eventoId: evento.id });
            return evento;
        } catch (error) {
            logger.error('Error creando evento completo:', error);
            throw error;
        }
    }

    async listarEventos(filtros?: Record<string, unknown>) {
        try {
            // Lista blanca de campos válidos para filtrar (ajustar según el modelo actual)
            const allowedFields = [
                'id',
                'name',
                'description',
                'type',
                'status',
                'isPredefined',
                'autoEvaluate',
                'logicOperator',
                'timeWindowStart',
                'timeWindowEnd',
                'createdById',
                'createdAt',
                'updatedAt',
                'version',
                'organizationId'
            ];
            // Elimina cualquier campo no permitido (como 'existe')
            const safeFiltros = Object.fromEntries(
                Object.entries(filtros || {}).filter(([key]) => allowedFields.includes(key))
            );

            logger.info('Filtros recibidos en listarEventos', { filtros, safeFiltros });

            return await prisma.gestorDeEvento.findMany({
                where: safeFiltros,
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: true,
                    User: true,
                    EjecucionEvento: true,
                    EventoVariableVisible: true
                }
            });
        } catch (error) {
            logger.error('Error listando eventos:', error);
            throw error;
        }
    }

    async obtenerEvento(id: string, organizationId?: string) {
        try {
            const where: { id: string; organizationId?: string } = { id };
            if (organizationId) where.organizationId = organizationId;
            return await prisma.gestorDeEvento.findFirst({
                where,
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: { include: { Vehicle: true } },
                    User: true,
                    EjecucionEvento: {
                        include: {
                            Session: true,
                            Vehicle: true
                        },
                        orderBy: { triggeredAt: 'desc' },
                        take: 10
                    }
                }
            });
        } catch (error) {
            logger.error('Error obteniendo evento:', error);
            throw error;
        }
    }

    async actualizarEvento(id: string, data: ActualizarEventoPayload, organizationId?: string) {
        try {
            const where: { id: string; organizationId?: string } = { id };
            if (organizationId) where.organizationId = organizationId;
            if (data.vehicles || data.vehiculos) {
                await prisma.gestorDeEventoVehicle.deleteMany({
                    where: { gestorDeEventoId: id }
                });
            }

            const name = data.name ?? data.nombre;
            const description = data.description ?? data.descripcion;
            const updatePayload: Record<string, unknown> = { updatedAt: new Date() };
            if (name !== undefined) updatePayload.name = name;
            if (description !== undefined) updatePayload.description = description;
            if (data.type !== undefined) updatePayload.type = data.type;
            if (data.status !== undefined) updatePayload.status = data.status;
            if (data.isPredefined !== undefined) updatePayload.isPredefined = data.isPredefined;
            if (data.autoEvaluate !== undefined) updatePayload.autoEvaluate = data.autoEvaluate;
            if (data.logicOperator !== undefined) updatePayload.logicOperator = data.logicOperator;

            const vehicles = data.vehicles ?? data.vehiculos;
            if (Array.isArray(vehicles) && vehicles.length > 0) {
                updatePayload.GestorDeEventoVehicle = {
                    create: vehicles.map((vehicleId: string) => ({
                        Vehicle: { connect: { id: vehicleId } },
                        updatedAt: new Date()
                    }))
                };
            }

            const evento = await prisma.gestorDeEvento.update({
                where,
                data: updatePayload,
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: true,
                    User: true
                }
            });
            return evento;
        } catch (error) {
            logger.error('Error actualizando evento:', error);
            throw error;
        }
    }

    async eliminarEvento(id: string, organizationId?: string) {
        try {
            const where: { id: string; organizationId?: string } = { id };
            if (organizationId) where.organizationId = organizationId;
            await prisma.ejecucionEvento.deleteMany({ where: { eventId: id } });
            await prisma.eventCondition.deleteMany({ where: { eventId: id } });
            await prisma.eventoVariableVisible.deleteMany({ where: { eventoId: id } });
            await prisma.gestorDeEventoVehicle.deleteMany({ where: { gestorDeEventoId: id } });
            logger.info('Dependencias eliminadas para el evento', { id });
            await prisma.gestorDeEvento.delete({ where });
            logger.info('Evento eliminado correctamente', { id });
        } catch (error) {
            logger.error('Error eliminando evento:', error);
            throw error;
        }
    }

    async eliminarTodosEventos(organizationId?: string) {
        try {
            const where = organizationId ? { organizationId } : {};
            await prisma.gestorDeEvento.deleteMany({ where });
        } catch (error) {
            logger.error('Error eliminando todos los eventos:', error);
            throw error;
        }
    }

    async obtenerEjecucionesEventos(filtros: Record<string, unknown> = {}, paginacion: { limit?: number; offset?: number } = {}) {
        try {
            const { limit = 50, offset = 0 } = paginacion;

            return await prisma.ejecucionEvento.findMany({
                where: filtros,
                include: {
                    GestorDeEvento: true,
                    Vehicle: true,
                    Session: true
                },
                orderBy: {
                    triggeredAt: 'desc'
                },
                take: limit,
                skip: offset
            });
        } catch (error) {
            logger.error('Error obteniendo ejecuciones:', error);
            throw error;
        }
    }

    async obtenerEjecucionEvento(id: string) {
        try {
            return await prisma.ejecucionEvento.findUnique({
                where: { id },
                include: {
                    GestorDeEvento: true,
                    Vehicle: true,
                    Session: true,
                    AccionDisparada: true
                }
            });
        } catch (error) {
            logger.error('Error obteniendo ejecución:', error);
            throw error;
        }
    }

    async obtenerEventosActivosVehiculo(vehicleId: string) {
        try {
            return await prisma.gestorDeEvento.findMany({
                where: {
                    status: 'ACTIVE',
                    GestorDeEventoVehicle: {
                        some: { vehicleId }
                    }
                },
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: true
                }
            });
        } catch (error) {
            logger.error('Error obteniendo eventos activos del vehículo:', error);
            throw error;
        }
    }

    async updateEventStatus(id: string, status: string) {
        try {
            return await prisma.gestorDeEvento.update({
                where: { id },
                data: { status: status as import('@prisma/client').EventStatus, updatedAt: new Date() },
                include: {
                    EventCondition: true,
                    GestorDeEventoVehicle: true,
                    User: true
                }
            });
        } catch (error) {
            logger.error('Error actualizando estado del evento:', error);
            throw error;
        }
    }
}
