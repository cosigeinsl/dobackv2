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
        <div className="relative w-full" style={{ minHeight: 'auto', height: 'auto' }}>
            {/* Filtros globales - fijos en la parte superior */}
            {showFilters && <GlobalFiltersBar />}

            {/* Contenido de la página */}
            <div
                className="w-full"
                style={{
                    paddingTop: showFilters ? '130px' : '74px', // 60px nav + ~70px filters
                    backgroundColor: '#ffffff',
                    minHeight: 'auto',
                    height: 'auto',
                    paddingBottom: 0,
                    marginBottom: 0
                }}
            >
                {children}
            </div>
        </div>
    );
};

export default FilteredPageWrapper;
