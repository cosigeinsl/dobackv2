import {
    ArrowsPointingInIcon,
    ArrowsPointingOutIcon
} from '@heroicons/react/24/outline';
import { useMap } from 'react-leaflet';
import React from 'react';

interface MapControlsProps {
    onFullscreen: () => void;
    isFullscreen: boolean;
    onResetView: () => void;
}

/**
 * ✅ P0 CRÍTICO: Componente compartido para controles personalizados del mapa
 * Proporciona zoom in/out, resetear vista y pantalla completa
 */
export const MapControls: React.FC<MapControlsProps> = ({ 
    onFullscreen, 
    isFullscreen, 
    onResetView 
}) => {
    const map = useMap();
    
    return (
        <div className="leaflet-top leaflet-right" style={{ zIndex: 1000 }}>
            <div className="leaflet-control leaflet-bar bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden">
                <button
                    onClick={() => map.zoomIn()}
                    className="leaflet-control-zoom-in flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors"
                    title="Acercar"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                </button>
                <button
                    onClick={() => map.zoomOut()}
                    className="leaflet-control-zoom-out flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title="Alejar"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                    </svg>
                </button>
                <button
                    onClick={onResetView}
                    className="flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title="Restablecer vista"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                </button>
                <button
                    onClick={onFullscreen}
                    className="flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                    type="button"
                >
                    {isFullscreen ? (
                        <ArrowsPointingInIcon className="w-5 h-5" />
                    ) : (
                        <ArrowsPointingOutIcon className="w-5 h-5" />
                    )}
                </button>
            </div>
        </div>
    );
};

