/**
 * Servicio de compresión de imágenes para optimización de PDFs
 * Reduce el tamaño de imágenes antes de incluirlas en PDFs
 */

import { logger } from '../utils/logger';
import sharp from 'sharp';

export interface CompressionOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number; // 1-100 para JPEG
    format?: 'jpeg' | 'png' | 'webp';
    progressive?: boolean; // Para JPEG progresivo
}

export class ImageCompressionService {
    /**
     * Comprime una imagen desde un buffer
     */
    static async compressImage(
        imageBuffer: Buffer,
        options: CompressionOptions = {}
    ): Promise<Buffer> {
        try {
            const {
                maxWidth = 1920,
                maxHeight = 1080,
                quality = 85,
                format = 'jpeg',
                progressive = true
            } = options;

            logger.debug('Comprimiendo imagen', {
                originalSize: imageBuffer.length,
                maxWidth,
                maxHeight,
                quality,
                format
            });

            let sharpInstance = sharp(imageBuffer)
                .resize(maxWidth, maxHeight, {
                    fit: 'inside',
                    withoutEnlargement: true
                });

            // Aplicar formato y calidad según el tipo
            if (format === 'jpeg') {
                sharpInstance = sharpInstance.jpeg({
                    quality,
                    progressive,
                    mozjpeg: true // Mejor compresión
                });
            } else if (format === 'png') {
                sharpInstance = sharpInstance.png({
                    quality,
                    compressionLevel: 9,
                    adaptiveFiltering: true
                });
            } else if (format === 'webp') {
                sharpInstance = sharpInstance.webp({
                    quality,
                    effort: 6 // 0-6, mayor esfuerzo = mejor compresión
                });
            }

            const compressedBuffer = await sharpInstance.toBuffer();

            const compressionRatio = ((1 - compressedBuffer.length / imageBuffer.length) * 100).toFixed(1);
            logger.info('Imagen comprimida exitosamente', {
                originalSize: imageBuffer.length,
                compressedSize: compressedBuffer.length,
                compressionRatio: `${compressionRatio}%`,
                format
            });

            return compressedBuffer;
        } catch (error) {
            logger.error('Error comprimiendo imagen', {
                error: error instanceof Error ? error.message : String(error)
            });
            // Si falla la compresión, devolver la imagen original
            return imageBuffer;
        }
    }

    /**
     * Comprime una imagen desde base64
     */
    static async compressImageFromBase64(
        base64Image: string,
        options: CompressionOptions = {}
    ): Promise<string> {
        try {
            // Remover prefijo data:image/...;base64, si existe
            const base64Data = base64Image.includes(',')
                ? base64Image.split(',')[1]
                : base64Image;

            const imageBuffer = Buffer.from(base64Data, 'base64');
            const compressedBuffer = await this.compressImage(imageBuffer, options);

            // Determinar el tipo MIME según el formato
            const mimeType = options.format === 'png'
                ? 'image/png'
                : options.format === 'webp'
                ? 'image/webp'
                : 'image/jpeg';

            return `data:${mimeType};base64,${compressedBuffer.toString('base64')}`;
        } catch (error) {
            logger.error('Error comprimiendo imagen desde base64', {
                error: error instanceof Error ? error.message : String(error)
            });
            return base64Image; // Devolver original si falla
        }
    }

    /**
     * Optimiza múltiples imágenes en paralelo
     */
    static async compressImages(
        images: Array<{ buffer: Buffer; options?: CompressionOptions }>
    ): Promise<Buffer[]> {
        try {
            const compressionPromises = images.map(({ buffer, options }) =>
                this.compressImage(buffer, options)
            );

            return await Promise.all(compressionPromises);
        } catch (error) {
            logger.error('Error comprimiendo múltiples imágenes', {
                error: error instanceof Error ? error.message : String(error),
                count: images.length
            });
            // Devolver imágenes originales si falla
            return images.map(({ buffer }) => buffer);
        }
    }

    /**
     * Obtiene estadísticas de una imagen sin comprimirla
     */
    static async getImageStats(imageBuffer: Buffer): Promise<{
        width: number;
        height: number;
        format: string;
        size: number;
    }> {
        try {
            const metadata = await sharp(imageBuffer).metadata();
            return {
                width: metadata.width || 0,
                height: metadata.height || 0,
                format: metadata.format || 'unknown',
                size: imageBuffer.length
            };
        } catch (error) {
            logger.error('Error obteniendo estadísticas de imagen', {
                error: error instanceof Error ? error.message : String(error)
            });
            return {
                width: 0,
                height: 0,
                format: 'unknown',
                size: imageBuffer.length
            };
        }
    }
}

