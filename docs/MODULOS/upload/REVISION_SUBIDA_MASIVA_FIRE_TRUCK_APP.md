# 📤 Revisión: Subida Masiva de Archivos fire-truck-app

## 📋 Resumen

Este documento analiza cómo **DobackSoft** procesa la subida masiva de archivos generados por el dispositivo **fire-truck-app**, especialmente cuando los archivos contienen **múltiples sesiones** en el mismo archivo.

---

## ✅ Estado Actual: DobackSoft SÍ Maneja Múltiples Sesiones

### **1. Parsers Preparados para Múltiples Sesiones**

Los parsers de DobackSoft **están diseñados** para detectar y procesar múltiples sesiones en el mismo archivo:

#### **Parser de Estabilidad** (`parseStabilityFile`)

```typescript
// ✅ Detecta múltiples sesiones en el mismo archivo
while (i < lines.length) {
    // Buscar inicio de sesión
    if (sessionPattern.test(lines[i])) {
        // Procesa esta sesión
        // ...
        // Si encuentra otra sesión, termina esta y empieza la siguiente
        if (sessionPattern.test(line)) {
            break; // Termina sesión actual
        }
    }
}
```

**Características**:
- ✅ Detecta cabeceras de sesión: `ESTABILIDAD;15/01/2025 10:30:45;DOBACK001;Sesión:1;`
- ✅ Procesa cada sesión por separado
- ✅ Valida números de sesión consecutivos
- ✅ Maneja timestamps interpolados por sesión
- ✅ Retorna estructura: `ParsedFileResult` con array de `sessions[]`

#### **Parser de GPS** (`parseGPSFile`)

```typescript
// ✅ Mismo patrón: procesa múltiples sesiones
while (i < lines.length) {
    if (sessionPattern.test(lines[i])) {
        // Procesa sesión GPS
        // ...
        // Detecta nueva sesión y termina la actual
        if (sessionPattern.test(line)) {
            break;
        }
    }
}
```

**Características**:
- ✅ Detecta: `GPS;15/01/2025 10:30:45;DOBACK001;Sesión:1;`
- ✅ Valida coordenadas, velocidades, timestamps
- ✅ Retorna múltiples sesiones en `ParsedFileResult`

#### **Parser de Rotativo** (`parseRotativoFile`)

```typescript
// ✅ También maneja múltiples sesiones
while (i < lines.length) {
    if (sessionPattern.test(lines[i])) {
        // Procesa sesión rotativo
        // ...
    }
}
```

---

## 🔄 Flujo de Subida Masiva

### **1. Endpoint de Subida Masiva**

**Ruta**: `POST /api/upload/multiple`

**Controlador**: `MassUploadController.uploadMultipleFiles()`

```typescript
async uploadMultipleFiles(req: AuthenticatedRequest, res: Response) {
    // 1. Recibe múltiples archivos
    const files = req.files as Record<string, FileInfo[]>;
    
    // 2. Agrupa por vehículo y fecha
    const vehicleSessions = this.groupFilesByVehicle(files);
    
    // 3. Procesa cada grupo
    for (const session of vehicleSessions) {
        const result = await this.processVehicleSession(
            session,
            organizationId,
            userId
        );
    }
}
```

### **2. Agrupación de Archivos**

```typescript
private groupFilesByVehicle(files: Record<string, FileInfo[]>): VehicleSession[] {
    const vehicleSessions: Map<string, VehicleSession> = new Map();
    
    // Agrupa por: vehículo + fecha
    // Ejemplo: "doback001_20250115"
    const key = `${vehicleName}_${date}`;
    
    // Agrupa archivos por tipo (CAN, GPS, ESTABILIDAD, ROTATIVO)
    session.files[fileType] = [file];
}
```

**Estructura resultante**:
```typescript
{
    vehicleId: "doback001",
    vehicleName: "DOBACK001",
    date: "2025-01-15",
    files: {
        ESTABILIDAD: [FileInfo],
        GPS: [FileInfo],
        CAN: [FileInfo],
        ROTATIVO: [FileInfo]
    }
}
```

### **3. Procesamiento de Archivos**

```typescript
private async processFile(file: FileInfo, fileType: string, ...) {
    // 1. Parsea el archivo (detecta múltiples sesiones automáticamente)
    const parsedResult = parseStabilityFile(file.buffer, descartes);
    
    // 2. Extrae todas las sesiones
    parsedData = parsedResult.sessions.flatMap(s => s.data);
    
    // 3. Log de sesiones detectadas
    logger.info(`ESTABILIDAD: ${parsedResult.metadata.totalSessions} sesiones, 
                 ${parsedResult.metadata.totalMeasurements} puntos`);
    
    // 4. Guarda datos en BD
    await this.saveParsedData(parsedData, fileType, session, organizationId);
}
```

---

## 📊 Estructura de Datos Retornada

### **ParsedFileResult**

```typescript
interface ParsedFileResult<T> {
    sessions: ParsedSession<T>[];  // ✅ Array de sesiones
    metadata: {
        totalSessions: number;      // ✅ Número de sesiones detectadas
        totalMeasurements: number;  // ✅ Total de mediciones
        fileFormat: 'old' | 'new';
        vehicleId: string;
        date: string;
        sessionNumbers: number[];   // ✅ Números de sesión [1, 2, 3, ...]
    };
    warnings: string[];
    errors: string[];
}
```

### **Ejemplo Real**

**Archivo**: `ESTABILIDAD_DOBACK001_20250115.txt`

```
ESTABILIDAD;15/01/2025 08:00:00;DOBACK001;Sesión:1;
ax;ay;az;...
[datos sesión 1]

ESTABILIDAD;15/01/2025 10:30:15;DOBACK001;Sesión:2;
ax;ay;az;...
[datos sesión 2]

ESTABILIDAD;15/01/2025 14:00:30;DOBACK001;Sesión:3;
ax;ay;az;...
[datos sesión 3]
```

**Resultado del Parser**:
```typescript
{
    sessions: [
        {
            sessionNumber: 1,
            startTime: Date("2025-01-15T08:00:00"),
            endTime: Date("2025-01-15T10:30:00"),
            data: [/* mediciones sesión 1 */]
        },
        {
            sessionNumber: 2,
            startTime: Date("2025-01-15T10:30:15"),
            endTime: Date("2025-01-15T14:00:00"),
            data: [/* mediciones sesión 2 */]
        },
        {
            sessionNumber: 3,
            startTime: Date("2025-01-15T14:00:30"),
            endTime: Date("2025-01-15T20:00:00"),
            data: [/* mediciones sesión 3 */]
        }
    ],
    metadata: {
        totalSessions: 3,
        totalMeasurements: 15000,
        sessionNumbers: [1, 2, 3]
    }
}
```

---

## ⚠️ Puntos a Revisar en Subida Masiva

### **1. Guardado en Base de Datos**

**Ubicación**: `MassUploadController.saveParsedData()`

```typescript
private async saveParsedData(data: any[], fileType: string, ...) {
    // ⚠️ PROBLEMA POTENCIAL: Busca UNA sesión principal por fecha
    const mainSession = await prisma.session.findFirst({
        where: {
            vehicleId: session.vehicleId,
            startTime: {
                gte: new Date(`${session.date}T00:00:00Z`),
                lt: new Date(`${session.date}T23:59:59Z`)
            }
        }
    });
    
    // ⚠️ Si hay múltiples sesiones en el archivo, todas se guardan
    // en la MISMA sesión de BD
    await this.saveStabilityData(data, mainSession.id);
}
```

**⚠️ PROBLEMA DETECTADO**:
- Si un archivo tiene **3 sesiones** (Sesión 1, 2, 3)
- Todas las mediciones se guardan en la **misma sesión de BD**
- No se crean sesiones separadas en BD para cada sesión del archivo

**Impacto**:
- ✅ Los datos se guardan correctamente
- ⚠️ Pero se pierde la información de que eran sesiones separadas
- ⚠️ El análisis puede confundirse si hay gaps temporales entre sesiones

### **2. Agrupación por Vehículo y Fecha**

**Ubicación**: `MassUploadController.groupFilesByVehicle()`

```typescript
const key = `${vehicleName}_${date}`;  // "doback001_2025-01-15"
```

**✅ Funciona bien**:
- Agrupa correctamente archivos del mismo vehículo y fecha
- Maneja múltiples tipos de archivo (CAN, GPS, ESTABILIDAD, ROTATIVO)

**⚠️ Consideración**:
- Si subes archivos de **diferentes días** en la misma subida, se agrupan correctamente
- Si subes archivos del **mismo día pero diferentes sesiones**, se agrupan en el mismo grupo

### **3. Procesamiento Secuencial**

```typescript
// Procesa cada grupo secuencialmente
for (const session of vehicleSessions) {
    await this.processVehicleSession(...);
}
```

**⚠️ Posible problema de rendimiento**:
- Si subes **muchos archivos** (ej: 50 archivos), se procesan **uno por uno**
- No hay procesamiento paralelo
- Puede ser lento para subidas masivas

---

## 🔍 Validaciones Implementadas

### **1. Validación de Sesiones Consecutivas**

```typescript
// ✅ Valida que los números de sesión sean consecutivos
if (sessionNumbers.length > 0) {
    const expected = sessionNumbers[sessionNumbers.length - 1] + 1;
    if (sessionNum !== expected) {
        warnings.push(`Sesión ${sessionNum}: Número no consecutivo (esperado ${expected})`);
    }
}
```

**Ejemplo**:
- Si encuentra Sesión 1, luego Sesión 3 (falta la 2)
- Genera warning: `"Sesión 3: Número no consecutivo (esperado 2)"`

### **2. Validación de Consistencia entre Tipos**

```typescript
// ✅ Valida que GPS, ESTABILIDAD y ROTATIVO tengan el mismo número de sesiones
export function validateSessionConsistency(
    estResult: ParsedFileResult<StabilityData>,
    gpsResult: ParsedFileResult<GPSPoint>,
    rotResult: ParsedFileResult<RotativoData>
): SessionConsistencyResult
```

**Valida**:
- ✅ Mismo número de sesiones en todos los tipos
- ✅ Números de sesión coinciden
- ✅ Mismo vehículo
- ✅ Misma fecha

---

## 📝 Recomendaciones para Subida Masiva

### **1. Crear Sesiones Separadas en BD**

**Problema actual**: Todas las sesiones de un archivo se guardan en la misma sesión de BD.

**Solución propuesta**:
```typescript
// En lugar de buscar UNA sesión principal:
const mainSession = await prisma.session.findFirst(...);

// Crear UNA sesión por cada sesión detectada en el archivo:
for (const parsedSession of parsedResult.sessions) {
    const dbSession = await prisma.session.create({
        data: {
            vehicleId: vehicle.id,
            startTime: parsedSession.startTime,
            endTime: parsedSession.endTime,
            sessionNumber: parsedSession.sessionNumber,
            // ...
        }
    });
    
    // Guardar mediciones en esta sesión específica
    await this.saveStabilityData(parsedSession.data, dbSession.id);
}
```

### **2. Procesamiento Paralelo**

**Problema actual**: Procesamiento secuencial puede ser lento.

**Solución propuesta**:
```typescript
// Procesar grupos en paralelo (con límite)
const BATCH_SIZE = 5;
for (let i = 0; i < vehicleSessions.length; i += BATCH_SIZE) {
    const batch = vehicleSessions.slice(i, i + BATCH_SIZE);
    await Promise.all(
        batch.map(session => this.processVehicleSession(...))
    );
}
```

### **3. Logging Mejorado**

**Agregar logs más detallados**:
```typescript
logger.info(`📊 Archivo ${file.originalname}:`, {
    sesionesDetectadas: parsedResult.metadata.totalSessions,
    mediciones: parsedResult.metadata.totalMeasurements,
    numerosSesion: parsedResult.metadata.sessionNumbers,
    warnings: parsedResult.warnings,
    errors: parsedResult.errors
});
```

### **4. Validación de Archivos Antes de Procesar**

**Agregar validación previa**:
```typescript
// Validar que todos los archivos del mismo vehículo/fecha tengan
// el mismo número de sesiones
const sessionCounts = {
    ESTABILIDAD: estResult?.metadata.totalSessions || 0,
    GPS: gpsResult?.metadata.totalSessions || 0,
    ROTATIVO: rotResult?.metadata.totalSessions || 0
};

if (sessionCounts.ESTABILIDAD !== sessionCounts.GPS) {
    warnings.push(`Inconsistencia: ESTABILIDAD tiene ${sessionCounts.ESTABILIDAD} sesiones, 
                   GPS tiene ${sessionCounts.GPS} sesiones`);
}
```

---

## ✅ Checklist de Subida Masiva

### **Antes de Subir**

- [ ] Verificar que los archivos tengan el formato correcto
- [ ] Verificar que los nombres de archivo sigan el patrón: `TIPO_DOBACKXXX_YYYYMMDD.txt`
- [ ] Verificar que los archivos del mismo vehículo/fecha tengan el mismo número de sesiones

### **Durante la Subida**

- [ ] Monitorear logs para ver sesiones detectadas
- [ ] Verificar warnings sobre sesiones no consecutivas
- [ ] Verificar errores de parsing

### **Después de Subir**

- [ ] Verificar que todas las sesiones se guardaron correctamente
- [ ] Verificar que los datos estén completos
- [ ] Revisar métricas de descartes (si hay muchos, revisar archivos)

---

## 🎯 Conclusiones

### **✅ Lo que Funciona Bien**

1. ✅ **Parsers detectan múltiples sesiones** correctamente
2. ✅ **Agrupación por vehículo/fecha** funciona bien
3. ✅ **Validaciones de consistencia** implementadas
4. ✅ **Manejo de errores** robusto

### **⚠️ Áreas de Mejora**

1. ⚠️ **Crear sesiones separadas en BD** para cada sesión del archivo
2. ⚠️ **Procesamiento paralelo** para subidas masivas
3. ⚠️ **Logging más detallado** de sesiones detectadas
4. ⚠️ **Validación previa** de consistencia entre archivos

### **📊 Compatibilidad con fire-truck-app**

**✅ Totalmente compatible**:
- Los archivos generados por fire-truck-app se procesan correctamente
- Las múltiples sesiones en el mismo archivo se detectan y procesan
- El formato es 100% compatible

**⚠️ Consideración**:
- Si fire-truck-app crea múltiples sesiones en el mismo archivo (por reinicios), todas se procesan
- Pero actualmente se guardan en la misma sesión de BD (puede ser confuso para análisis)

---

**Fecha de revisión**: 15/01/2025  
**Versión analizada**: DobackSoft (última versión)

