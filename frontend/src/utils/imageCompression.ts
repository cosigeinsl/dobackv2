/**
 * Utilidad de compresión de imágenes en el cliente
 * Optimiza imágenes antes de incluirlas en PDFs
 */

import { logger } from './logger';

export interface CompressionOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number; // 0-1 para JPEG
    format?: 'jpeg' | 'png';
}

/**
 * Comprime una imagen desde base64 usando canvas
 */
export async function compressImage(
    base64Image: string,
    options: CompressionOptions = {}
): Promise<string> {
    try {
        const {
            maxWidth = 1920,
            maxHeight = 1080,
            quality = 0.85,
            format = 'jpeg'
        } = options;

        // Remover prefijo data:image/...;base64, si existe
        const base64Data = base64Image.includes(',')
            ? base64Image.split(',')[1]
            : base64Image;

        // Crear imagen desde base64
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = reject;
            img.src = `data:image/png;base64,${base64Data}`;
        });

        // Calcular dimensiones manteniendo aspect ratio
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height);
            width = width * ratio;
            height = height * ratio;
        }

        // Crear canvas y dibujar imagen redimensionada
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
            logger.warn('No se pudo obtener contexto 2D del canvas');
            return base64Image;
        }

        // Mejorar calidad de renderizado
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        ctx.drawImage(img, 0, 0, width, height);

        // Convertir a formato deseado
        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const compressedBase64 = canvas.toDataURL(mimeType, quality);

        const originalSize = base64Image.length;
        const compressedSize = compressedBase64.length;
        const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);

        logger.debug('Imagen comprimida', {
            originalSize,
            compressedSize,
            compressionRatio: `${compressionRatio}%`,
            format,
            dimensions: `${width}x${height}`
        });

        return compressedBase64;
    } catch (error) {
        logger.error('Error comprimiendo imagen', {
            error: error instanceof Error ? error.message : String(error)
        });
        // Si falla, devolver imagen original
        return base64Image;
    }
}

/**
 * Comprime múltiples imágenes en paralelo
 */
export async function compressImages(
    images: Array<{ base64: string; options?: CompressionOptions }>
): Promise<string[]> {
    try {
        const compressionPromises = images.map(({ base64, options }) =>
            compressImage(base64, options)
        );

        return await Promise.all(compressionPromises);
    } catch (error) {
        logger.error('Error comprimiendo múltiples imágenes', {
            error: error instanceof Error ? error.message : String(error),
            count: images.length
        });
        // Devolver imágenes originales si falla
        return images.map(({ base64 }) => base64);
    }
}

/**
 * Optimiza una imagen capturada con html2canvas antes de añadirla al PDF
 */
export async function optimizeCanvasImage(
    canvas: HTMLCanvasElement,
    options: CompressionOptions = {}
): Promise<string> {
    try {
        const base64 = canvas.toDataURL('image/jpeg', options.quality || 0.85);
        return await compressImage(base64, {
            ...options,
            format: 'jpeg'
        });
    } catch (error) {
        logger.error('Error optimizando imagen de canvas', {
            error: error instanceof Error ? error.message : String(error)
        });
        return canvas.toDataURL('image/jpeg', 0.85);
    }
}

