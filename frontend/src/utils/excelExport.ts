/**
 * Utilidad para exportar datos a Excel.
 * Usa xlsx (ya en dependencias). Puede extenderse para más tablas.
 */

import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import { logger } from './logger';

/**
 * Exporta un array de objetos a archivo Excel.
 * @param data Array de objetos (cada objeto = fila, keys = columnas)
 * @param fileName Nombre del archivo sin extensión
 * @param sheetName Nombre de la hoja
 */
export function exportToExcel<T extends Record<string, unknown>>(
  data: T[],
  fileName: string,
  sheetName = 'Datos'
): void {
  try {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const fullName = `${fileName}_${new Date().toISOString().split('T')[0]}.xlsx`;
    saveAs(blob, fullName);
    logger.info('Exportación Excel completada', { fileName: fullName, rows: data.length });
  } catch (error) {
    logger.error('Error exportando a Excel', { error });
    throw error;
  }
}
