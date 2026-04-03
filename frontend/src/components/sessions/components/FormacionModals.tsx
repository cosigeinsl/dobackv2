/**
 * FormacionModals — Modales de formación (caso de estudio + evaluación)
 * Extraído de SessionsAndRoutesView.tsx
 */

import React from 'react';
import { EvaluateSessionModal, type SessionItemForEvaluation } from '../../formacion/EvaluateSessionModal';
import { SaveCaseStudyModal } from '../../formacion/SaveCaseStudyModal';
import type { DailySummary } from '../sessionsAndRoutesTypes';

interface SessionDataForModal {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    duration: number;
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
    rotativoTime: undefined;
}

interface FormacionModalsProps {
    saveCaseModalOpen: boolean;
    evaluateModalOpen: boolean;
    onCloseSaveCase: () => void;
    onCloseEvaluate: () => void;
    onSuccess: (message: string) => void;
    currentDailySummary: DailySummary | undefined;
    selectedVehicleId: string;
    selectedDay: string;
    hasRouteData: boolean;
    sessionsOfDay: SessionItemForEvaluation[];
}

function buildSessionData(
    summary: DailySummary | undefined,
    vehicleId: string,
    day: string,
    hasRoute: boolean
): SessionDataForModal | null {
    if (!summary || !hasRoute || !vehicleId || !day) return null;
    return {
        sessionId: summary.sessionIds?.[0] || '',
        vehicleId,
        vehicleName: summary.vehicleName,
        date: day,
        duration: summary.totalDurationSeconds || 0,
        distance: summary.totalDistanceKm || 0,
        avgSpeed: summary.avgSpeed || 0,
        maxSpeed: summary.maxSpeed || 0,
        eventCount: summary.totalEvents || 0,
        rotativoTime: undefined,
    };
}

export const FormacionModals: React.FC<FormacionModalsProps> = ({
    saveCaseModalOpen,
    evaluateModalOpen,
    onCloseSaveCase,
    onCloseEvaluate,
    onSuccess,
    currentDailySummary,
    selectedVehicleId,
    selectedDay,
    hasRouteData,
    sessionsOfDay,
}) => {
    const sessionData = buildSessionData(currentDailySummary, selectedVehicleId, selectedDay, hasRouteData);

    return (
        <>
            <SaveCaseStudyModal
                open={saveCaseModalOpen}
                onClose={onCloseSaveCase}
                sessionData={sessionData}
                onSuccess={() => onSuccess('Caso de estudio guardado correctamente')}
            />

            <EvaluateSessionModal
                open={evaluateModalOpen}
                onClose={onCloseEvaluate}
                sessionData={sessionData}
                sessionsOfDay={sessionsOfDay.length > 0 ? sessionsOfDay : undefined}
                sessionIdsOfDay={currentDailySummary?.sessionIds ?? undefined}
                onSuccess={() => onSuccess('Evaluación guardada correctamente')}
            />
        </>
    );
};
