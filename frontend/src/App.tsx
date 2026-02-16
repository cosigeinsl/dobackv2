import React from 'react';
import { Toaster } from 'react-hot-toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PDFExportProvider } from './contexts/PDFExportContext';
import { PDFExportOptionsProvider } from './contexts/PDFExportOptionsContext';
import { TVWallModeProvider } from './contexts/TVWallModeContext';
import { VehicleProvider } from './contexts/VehicleContext';
import { AppRoutes } from './routes';
import './styles/global.css';

// Chart.js y chartjs-plugin-zoom se registran en los componentes que los usan
// (StabilityChart, TelemetryChart) para no cargar gráficos en el arranque (bundle-defer-third-party).

function App() {
    return (
        <ErrorBoundary>
            <TVWallModeProvider>
            <PDFExportProvider>
                <PDFExportOptionsProvider>
                    <VehicleProvider>
                        <AppRoutes />
                        <Toaster
                            position="top-right"
                            toastOptions={{
                                duration: 4000,
                                style: {
                                    background: '#363636',
                                    color: '#fff',
                                },
                                success: {
                                    duration: 3000,
                                    iconTheme: {
                                        primary: '#4ade80',
                                        secondary: '#fff',
                                    },
                                },
                                error: {
                                    duration: 5000,
                                    iconTheme: {
                                        primary: '#ef4444',
                                        secondary: '#fff',
                                    },
                                },
                            }}
                        />
                    </VehicleProvider>
                </PDFExportOptionsProvider>
            </PDFExportProvider>
            </TVWallModeProvider>
        </ErrorBoundary>
    );
}

export default App;