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
        <div className="relative w-full" style={{ minHeight: 'auto', height: 'auto', margin: 0, padding: 0, backgroundColor: '#dbeafe' }}>
            {/* Filtros globales - fijos en la parte superior */}
            {showFilters && <GlobalFiltersBar />}

            {/* Contenido de la página */}
            <div
                className="w-full"
                style={{
                    paddingTop: showFilters ? '140px' : '80px', // 60px nav + 60px filters + 20px separación
                    backgroundColor: '#dbeafe',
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
