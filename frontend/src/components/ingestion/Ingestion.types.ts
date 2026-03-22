export interface OrgOption {
    id: string;
    name: string;
}

export const ALL_ORGS = '__ALL_ORGS__';

export interface OrgData {
    orgId: string;
    orgName: string;
    dailySummary: DailySummary | null;
    summary: IngestionSummary | null;
    jobs: IngestionJob[];
}

export interface IngestionSummary {
    totalDetected: number;
    totalProcessed: number;
    totalFailed: number;
    totalPending: number;
    lastProcessedAt: string | null;
    byType: {
        [key: string]: {
            detected: number;
            processed: number;
            failed: number;
        };
    };
}

export interface IngestionJobErrorDetails {
    blockedReason?: string;
    skippedReason?: string;
    completedReason?: string;
    processingNote?: string;
    missingTypes?: string[];
    existingSessionId?: string;
    existingTrainingSessionId?: string;
    fixedBy?: string;
    fixedAt?: string;
    note?: string;
}

export interface IngestionJob {
    id: string;
    fileName: string;
    fileType: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    detectedAt: string;
    startedAt: string | null;
    completedAt: string | null;
    errorMessage: string | null;
    errorDetails?: IngestionJobErrorDetails | null;
    sessionIds: string[];
    Vehicle: {
        id: string;
        name: string;
        identifier: string;
    } | null;
}

export interface DailySummary {
    date: string;
    summary: {
        totalVehicles: number;
        totalSuccessfulSessions: number;
        totalFailedUploads: number;
        vehiclesWithIssues: number;
    };
    vehicles: VehicleSummary[];
    message?: string;
}

export interface VehicleSummary {
    vehicleId: string;
    vehicleName: string;
    vehicleIdentifier: string;
    successfulSessions: number;
    failedUploads: number;
    missingFiles: string[];
    sessionIds: string[];
    uploadedFiles: {
        type: string;
        filename: string;
        uploadedAt: string;
    }[];
    ingestionJobs: {
        id: string;
        fileName: string;
        fileType: string;
        status: string;
        errorMessage?: string;
        detectedAt: string;
        completedAt?: string;
    }[];
    lastActivity: string;
}

export interface FileWatcherStatus {
    isWatching: boolean;
    autoProcess: boolean;
}

export interface IngestionState {
    summary: IngestionSummary | null;
    jobs: IngestionJob[];
    dailySummary: DailySummary | null;
    loading: boolean;
    error: string | null;
    scanning: boolean;
    processing: boolean;
    forceRescanning: boolean;
    fixingPending: boolean;
    fileWatcherStatus: FileWatcherStatus | null;
    fileWatcherLoading: boolean;
    regenerating: boolean;
    regeneratingEvents: boolean;
    backingUp: boolean;
}

export interface IngestionUIState {
    scanDialogOpen: boolean;
    forceRescanDialogOpen: boolean;
    deleteDialogOpen: boolean;
    deleteVehicleConfirmOpen: boolean;
    regenerateDialogOpen: boolean;
    regenerateEventsDialogOpen: boolean;
    scanStartDate: string;
    forceStartDate: string;
    regenerateFromDate: string;
    autoFindData: boolean;
    scanAllOrgs: boolean;
    ingestIntoAllOrgs: boolean;
    forceScanAllOrgs: boolean;
    forceIngestIntoAllOrgs: boolean;
    selectedDate: string;
    regenerateFlow: 'server' | 'stability';
    regenerateVerbose: boolean;
}

export const VALID_FILE_TYPES = ['GPS', 'ESTABILIDAD', 'ROTATIVO'] as const;

export type ValidFileType = typeof VALID_FILE_TYPES[number];
