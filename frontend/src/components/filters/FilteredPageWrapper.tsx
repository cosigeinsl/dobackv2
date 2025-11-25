import React, { ReactNode } from 'react';
import GlobalFiltersBar from './GlobalFiltersBar';

interface FilteredPageWrapperProps {
    children: ReactNode;
    showFilters?: boolean;
}

const FilteredPageWrapper: React.FC<FilteredPageWrapperProps> = ({
    children,
    showFilters = true
}) => {
    return (
        <div className="relative w-full" style={{ minHeight: 'auto', height: 'auto', margin: 0, padding: 0, backgroundColor: '#ffffff', position: 'relative' }}>
            {/* Filtros globales - fijos en la parte superior */}
                {showFilters && (
                    <div style={{ position: 'fixed', top: '60px', left: 0, right: 0, zIndex: 999, width: '100%', pointerEvents: 'auto' }}>
                        <GlobalFiltersBar position="fixed" />
                    </div>
                )}

                {/* Contenido de la página */}
                <div
                    className="w-full"
                    style={{
                        paddingTop: showFilters ? '140px' : '80px', // 60px nav + 80px filters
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
