#!/bin/bash
# Script para verificar qué backups están disponibles y cuáles tienen datos

BACKUP_DIR="/root/dobacksoft/backups"
DESKTOP_DIR="/home/doback/Desktop"

echo "========================================"
echo "  VERIFICAR BACKUPS DISPONIBLES"
echo "========================================"
echo ""

# 1. Buscar archivos SQL en el directorio de backups
echo "1. Archivos SQL en $BACKUP_DIR:"
echo ""
if [ -d "$BACKUP_DIR" ]; then
    find "$BACKUP_DIR" -name "*.sql" -o -name "*.sql.gz" -o -name "*.sqlc" | while read file; do
        if [ -f "$file" ]; then
            SIZE=$(du -h "$file" | cut -f1)
            LINES=$(wc -l < "$file" 2>/dev/null || echo "0")
            echo "   $file"
            echo "      Tamaño: $SIZE"
            echo "      Líneas: $LINES"
            
            # Verificar si tiene CREATE TABLE
            TABLE_COUNT=$(grep -c "^CREATE TABLE" "$file" 2>/dev/null || echo "0")
            if [ "$TABLE_COUNT" -gt 0 ]; then
                echo "      Tablas CREATE TABLE: $TABLE_COUNT"
            fi
            
            # Verificar si tiene INSERT
            INSERT_COUNT=$(grep -c "^INSERT INTO" "$file" 2>/dev/null || echo "0")
            if [ "$INSERT_COUNT" -gt 0 ]; then
                echo "      INSERTs: $INSERT_COUNT"
            fi
            
            echo ""
        fi
    done
else
    echo "   Directorio no existe"
fi

# 2. Buscar archivos SQL en el escritorio de doback
echo "2. Archivos SQL en $DESKTOP_DIR:"
echo ""
if [ -d "$DESKTOP_DIR" ]; then
    find "$DESKTOP_DIR" -name "*.sql" -o -name "*.sql.gz" | while read file; do
        if [ -f "$file" ]; then
            SIZE=$(du -h "$file" | cut -f1)
            LINES=$(wc -l < "$file" 2>/dev/null || echo "0")
            echo "   $file"
            echo "      Tamaño: $SIZE"
            echo "      Líneas: $LINES"
            
            # Verificar si tiene CREATE TABLE
            TABLE_COUNT=$(grep -c "^CREATE TABLE" "$file" 2>/dev/null || echo "0")
            if [ "$TABLE_COUNT" -gt 0 ]; then
                echo "      Tablas CREATE TABLE: $TABLE_COUNT"
            fi
            
            # Verificar si tiene INSERT
            INSERT_COUNT=$(grep -c "^INSERT INTO" "$file" 2>/dev/null || echo "0")
            if [ "$INSERT_COUNT" -gt 0 ]; then
                echo "      INSERTs: $INSERT_COUNT"
            fi
            
            # Verificar si tiene COPY (formato pg_dump)
            COPY_COUNT=$(grep -c "^COPY" "$file" 2>/dev/null || echo "0")
            if [ "$COPY_COUNT" -gt 0 ]; then
                echo "      COPYs: $COPY_COUNT"
            fi
            
            echo ""
        fi
    done
else
    echo "   Directorio no existe"
fi

# 3. Resumen de archivos con datos
echo "3. Archivos con datos (más de 100 líneas y tablas):"
echo ""
find "$BACKUP_DIR" "$DESKTOP_DIR" -name "*.sql" -o -name "*.sql.gz" 2>/dev/null | while read file; do
    if [ -f "$file" ]; then
        LINES=$(wc -l < "$file" 2>/dev/null || echo "0")
        TABLE_COUNT=$(grep -c "^CREATE TABLE" "$file" 2>/dev/null || echo "0")
        INSERT_COUNT=$(grep -c "^INSERT INTO" "$file" 2>/dev/null || echo "0")
        COPY_COUNT=$(grep -c "^COPY" "$file" 2>/dev/null || echo "0")
        
        if [ "$LINES" -gt 100 ] && ([ "$TABLE_COUNT" -gt 0 ] || [ "$INSERT_COUNT" -gt 0 ] || [ "$COPY_COUNT" -gt 0 ]); then
            SIZE=$(du -h "$file" | cut -f1)
            echo "   ✅ $file"
            echo "      Tamaño: $SIZE, Líneas: $LINES"
            echo "      Tablas: $TABLE_COUNT, INSERTs: $INSERT_COUNT, COPYs: $COPY_COUNT"
            echo ""
        fi
    fi
done

echo "========================================"

