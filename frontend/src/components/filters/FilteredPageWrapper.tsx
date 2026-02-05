import React, { ReactNode } from 'react';

interface FilteredPageWrapperProps {
    children: ReactNode;
    showFilters?: boolean; // Mantenido para compatibilidad, pero la barra ahora viene del layout
}

/**
 * Wrapper simple para páginas con contenido filtrado.
 * La barra de filtros ahora se renderiza centralmente desde MainLayout.
 * Este componente solo maneja el layout del contenido.
 */
const FilteredPageWrapper: React.FC<FilteredPageWrapperProps> = ({
    children,
    showFilters = true // Mantenido para compatibilidad pero no se usa
}) => {
    return (
        <div className="relative w-full" style={{ minHeight: 'auto', height: 'auto', margin: 0, padding: 0, backgroundColor: '#ffffff', position: 'relative' }}>
            {/* Contenido de la página */}
            <div
                className="w-full"
                style={{
                    paddingTop: 0, // El padding lo maneja MainLayout con margin-top
                    backgroundColor: '#ffffff',
                    minHeight: 'auto',
                    height: 'auto',
                    paddingBottom: 0,
                    marginBottom: 0,
                    margin: 0,
                    paddingLeft: 0,
                    paddingRight: 0
                }}
            >
                {children}
            </div>
        </div>
    );
};

export default FilteredPageWrapper;
