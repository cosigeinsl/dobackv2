/**
 * Exportación a Excel vía exceljs (sin SheetJS/xlsx).
 */

import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { logger } from './logger';

/**
 * Exporta un array de objetos a archivo .xlsx
 */
export async function exportToExcel<T extends Record<string, unknown>>(
  data: T[],
  fileName: string,
  sheetName = 'Datos'
): Promise<void> {
  try {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName.substring(0, 31));

    if (data.length === 0) {
      sheet.addRow(['Sin datos']);
    } else {
      const keys = Object.keys(data[0]);
      sheet.addRow(keys);
      sheet.getRow(1).font = { bold: true };
      for (const row of data) {
        sheet.addRow(keys.map((k) => {
          const v = row[k];
          if (v === null || v === undefined) return '';
          if (typeof v === 'object') return JSON.stringify(v);
          return v;
        }));
      }
    }

    const buf = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buf], {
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
