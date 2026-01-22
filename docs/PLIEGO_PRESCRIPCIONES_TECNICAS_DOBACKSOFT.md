# PLIEGO DE PRESCRIPCIONES TÉCNICAS

## Sistema software para análisis, gestión y explotación de datos de conducción de vehículos de emergencia con módulo de formación

---

## 1. OBJETO DEL CONTRATO

El objeto del presente pliego es la definición de los requisitos técnicos para la contratación de un sistema software destinado al análisis, gestión y explotación de datos de conducción de vehículos de emergencia, así como a la utilización de dichos datos con fines formativos y de mejora continua.

El sistema deberá permitir a los responsables del servicio disponer de una visión objetiva del uso de la flota, identificar riesgos en la conducción, apoyar la toma de decisiones orientadas a la mejora de la seguridad y la eficiencia operativa, e incorporar un módulo específico de formación basado en datos reales de conducción.

---

## 2. JUSTIFICACIÓN DE LA NECESIDAD

Los cuerpos de bomberos y servicios de emergencia operan flotas de vehículos en contextos de alta exigencia, donde la seguridad, la rapidez de respuesta y la correcta toma de decisiones resultan críticas.

Durante la actividad diaria se generan grandes volúmenes de datos relacionados con la conducción, los recorridos, las velocidades, el estado operativo del vehículo y el contexto operativo. La ausencia de herramientas específicas para el análisis y explotación de estos datos dificulta la identificación sistemática de riesgos, la evaluación objetiva del comportamiento de conducción y la implantación de medidas preventivas y formativas basadas en información real.

Se hace necesaria, por tanto, la implantación de un sistema software que permita transformar los datos operativos en información estructurada, verificable y útil, orientada tanto a la gestión de la flota como a la formación continua del personal conductor.

---

## 3. DESCRIPCIÓN GENERAL DEL SISTEMA SOLICITADO

El sistema solicitado deberá consistir en una plataforma software accesible por múltiples usuarios autorizados y orientada al análisis centralizado de la actividad de una flota de vehículos de emergencia.

Deberá permitir el análisis de múltiples vehículos de forma simultánea, con información consultable por períodos temporales configurables, y ofrecer de manera integrada funcionalidades de análisis operativo, análisis de estabilidad, telemetría avanzada, inteligencia artificial y formación basada en datos reales de conducción.

El sistema deberá estar diseñado para su uso en organismos del sector público y adaptado a entornos operativos de emergencia, con capacidad multi-organización y aislamiento completo de datos entre organizaciones.

---

## 4. REQUISITOS FUNCIONALES GENERALES

El sistema deberá permitir, como mínimo, las siguientes capacidades generales:

* Análisis del uso operativo de la flota de vehículos.
* Visualización de indicadores agregados de conducción (KPIs ejecutivos).
* Análisis de estabilidad y detección automática de eventos de conducción exigente.
* Representación geográfica de zonas de riesgo y puntos negros.
* Análisis de velocidad en contexto operativo con consideración de situación de emergencia.
* Análisis detallado de recorridos y jornadas completas con trazabilidad GPS.
* Telemetría avanzada con datos CAN y GPS en tiempo real.
* Generación de informes automáticos exportables en formato PDF.
* Utilización de los datos con fines formativos mediante reproducción visual de jornadas.
* Análisis asistido por inteligencia artificial con detección de patrones y recomendaciones.
* Gestión de geocercas (parques, talleres) con eventos automáticos de entrada/salida.
* Sistema de alertas configurables con notificaciones automáticas.
* Gestión de mantenimiento preventivo, correctivo y predictivo.

---

## 5. REQUISITOS DE ANÁLISIS OPERATIVO

El sistema deberá permitir la visualización de indicadores operativos agregados que reflejen el uso real de la flota, incluyendo, entre otros:

* Horas de conducción efectiva.
* Distancia total recorrida.
* Velocidad media de la flota.
* Uso del rotativo u otros sistemas de señalización (porcentaje de tiempo).
* Indicadores de estabilidad de la conducción (total de incidencias, clasificadas por severidad).
* Tiempo distribuido por estados operativos (parque, taller, emergencia, siniestro, regreso).
* Número de salidas en emergencia.
* Tiempo fuera de parque.
* Tiempo en taller.

Dichos indicadores deberán facilitar una comprensión rápida del comportamiento general de los vehículos y permitir comparaciones temporales mediante gráficas interactivas.

El sistema deberá incluir un modo de visualización especializado para presentaciones (modo TV Wall) que muestre los KPIs principales en formato de gran tamaño, adecuado para salas de control o presentaciones ejecutivas.

---

## 6. REQUISITOS DE ANÁLISIS DE ESTABILIDAD Y ZONAS DE RIESGO

El sistema deberá ser capaz de analizar la conducción y detectar automáticamente maniobras exigentes, tales como:

* Frenadas bruscas.
* Giros intensos (curvas exigentes).
* Aceleraciones bruscas.
* Impactos o colisiones.

Los eventos detectados deberán representarse de forma geográfica, permitiendo identificar zonas donde este tipo de situaciones se repiten con mayor frecuencia (puntos negros).

El sistema deberá permitir la clasificación de los eventos en distintos niveles de severidad (leve, moderada, grave/crítica) basándose en índices físicos de estabilidad (Índice de Estabilidad - SI) y considerando el contexto operativo.

El sistema deberá incluir funcionalidades de clustering de eventos para identificar zonas de riesgo concentrado, con visualización en mapa interactivo y ranking de severidad por ubicación.

---

## 7. REQUISITOS DE ANÁLISIS DE VELOCIDAD

El sistema deberá permitir el análisis de la velocidad de los vehículos teniendo en cuenta el contexto operativo.

Deberá ser posible detectar excesos de velocidad considerando:
* El tipo de vía (urbana, interurbana, autopista).
* Si el vehículo circulaba en situación de emergencia (rotativo encendido).
* Los límites de velocidad establecidos por la normativa vigente (DGT).

Cada exceso deberá quedar asociado a su ubicación geográfica (coordenadas GPS), nivel de gravedad (leve, moderado, grave) y condiciones operativas (estado del rotativo, clave operacional).

El sistema deberá evitar interpretaciones descontextualizadas, diferenciando claramente entre situaciones de emergencia y circulación normal.

El análisis de velocidad deberá incluir:
* Visualización en mapa de todos los excesos detectados.
* Estadísticas consolidadas (total de excesos por tipo, por vehículo, por período).
* Filtros configurables por vehículo, fecha, tipo de exceso y gravedad.
* Exportación de resultados en formato PDF.

---

## 8. REQUISITOS DE ANÁLISIS DE RECORRIDOS Y JORNADAS

El sistema deberá permitir el análisis detallado de jornadas completas de conducción.

Deberán poder visualizarse:
* Los recorridos realizados mediante representación GPS en mapa interactivo.
* Los eventos detectados durante la jornada, georreferenciados y sincronizados con la ruta.
* Los estados operativos del vehículo durante el recorrido (parque, emergencia, siniestro, regreso).
* Estadísticas consolidadas del día (distancia, duración, velocidad media, eventos detectados).

El sistema deberá facilitar la trazabilidad completa de la actividad de cada vehículo, permitiendo:
* Selección de vehículo y sesión mediante interfaz intuitiva.
* Visualización de timeline operativo con segmentos temporales coloreados según estado.
* Navegación temporal por la jornada con sincronización automática entre mapa y timeline.
* Ranking de sesiones por diferentes métricas (número de eventos, distancia, duración, velocidad).

---

## 9. REQUISITOS DE TELEMETRÍA AVANZADA

El sistema deberá permitir el análisis de datos técnicos del vehículo en tiempo real, incluyendo:

* Datos CAN (Controller Area Network) del vehículo.
* Datos GPS con coordenadas, velocidad y timestamps.
* Estado del rotativo y otros sistemas de señalización.
* Correlación temporal entre datos CAN, GPS y estado operativo.

El sistema deberá incluir:
* Visualización de datos CAN en tiempo real o histórico.
* Mapa GPS interactivo con puntos coloreados según tipo de evento o estado.
* Comparador CAN/GPS para análisis cruzado de datos.
* Alarmas configurables por variable con umbrales personalizables.
* Visualización de puntos GPS coloreados según evento detectado.

---

## 10. REQUISITOS DE INFORMES Y EXPLOTACIÓN DE DATOS

El sistema deberá permitir la generación de informes automáticos que recojan la información analizada.

Los informes deberán ser exportables en formato PDF y deberán incluir:
* Métricas consolidadas y KPIs principales.
* Representaciones gráficas (gráficas de pastel, barras, temporales).
* Mapas con rutas y eventos georreferenciados.
* Tablas detalladas de eventos, sesiones o análisis específicos.
* Análisis y observaciones generadas automáticamente.
* Formato A4 profesional adecuado para archivo, revisión y auditoría.

El sistema deberá permitir la exportación en un solo clic desde múltiples módulos:
* Dashboard ejecutivo (KPIs).
* Análisis de estabilidad.
* Sesiones y recorridos.
* Análisis de velocidad.
* Puntos negros.

Adicionalmente, el sistema deberá permitir la programación de reportes automáticos (semanal, mensual) con envío por correo electrónico a destinatarios configurados.

---

## 11. REQUISITOS DE FORMACIÓN BASADA EN DATOS REALES

El sistema deberá incluir un módulo orientado a la formación de los conductores basado en datos reales de conducción.

Este módulo deberá permitir, como mínimo:

* **Reproducción visual de jornadas reales:**
  - Visor operativo temporal con reproducción paso a paso de misiones completas.
  - Timeline interactivo que representa toda la jornada desde inicio hasta fin.
  - Segmentos temporales coloreados según estado operativo del vehículo.
  - Marcadores automáticos de eventos relevantes en la timeline.
  - Control de reproducción (pausa, avance, retroceso, cambio de velocidad).
  - Sincronización automática entre mapa GPS, timeline y métricas en tiempo real.

* **Análisis detallado de situaciones concretas:**
  - Visualización de métricas en tiempo real durante la reproducción (velocidad, aceleración, índice de estabilidad, distancia, tiempo).
  - HUD (Head-Up Display) de conducción con interpretación visual del comportamiento.
  - Visualización avanzada del movimiento del vehículo (inclinaciones laterales y longitudinales).
  - Análisis de eventos específicos con contexto completo.

* **Creación de casos de estudio a partir de jornadas reales:**
  - Guardar sesiones completas como casos de estudio.
  - Categorización de casos (buena práctica, error común, caso crítico).
  - Biblioteca de casos de estudio con búsqueda y filtros.
  - Títulos, descripciones y etiquetas temáticas para cada caso.

* **Comparación de distintas jornadas con fines formativos:**
  - Comparador dual que permite analizar dos jornadas operativas simultáneamente.
  - Visualización de ambas rutas superpuestas en mapa compartido.
  - Comparación visual de recorridos, eventos y comportamientos.
  - Timelines sincronizados o independientes para cada sesión.
  - Estadísticas comparativas entre sesiones.
  - Identificación de diferencias en estilos de conducción, evolución temporal o variaciones entre turnos.

El objetivo de este módulo será facilitar el aprendizaje a partir de la experiencia real y apoyar la mejora continua de la conducción en operaciones de emergencia.

---

## 12. REQUISITOS DE INTELIGENCIA ARTIFICIAL

El sistema deberá incorporar funcionalidades de inteligencia artificial para el análisis avanzado de datos, incluyendo:

* **Chat IA especializado:**
  - Interfaz de chat para consultas sobre los datos de la flota.
  - Respuestas contextualizadas basadas en los datos reales del sistema.
  - Análisis conversacional de métricas, eventos y tendencias.

* **Detección automática de patrones:**
  - Identificación automática de patrones de conducción.
  - Detección de anomalías en el comportamiento.
  - Análisis de tendencias temporales.

* **Recomendaciones automáticas:**
  - Generación de recomendaciones explicadas basadas en el análisis de datos.
  - Sugerencias de mejora para conductores específicos.
  - Recomendaciones de mantenimiento predictivo.

* **Generación de reportes con IA:**
  - Generación automática de narrativas para reportes PDF.
  - Análisis textual de los datos con interpretaciones contextualizadas.
  - Resúmenes ejecutivos generados automáticamente.

---

## 13. REQUISITOS DE GESTIÓN DE GEOCERCAS

El sistema deberá permitir la gestión completa de geocercas (zonas geográficas delimitadas), incluyendo:

* **CRUD completo de zonas:**
  - Creación, lectura, actualización y eliminación de geocercas.
  - Definición de zonas para parques, talleres u otras ubicaciones relevantes.
  - Delimitación geográfica mediante polígonos o círculos.

* **Eventos automáticos:**
  - Detección automática de entrada y salida de vehículos en geocercas.
  - Registro de tiempo dentro de cada zona.
  - Detección de violaciones (entradas no autorizadas, salidas fuera de horario).

* **Integración con análisis:**
  - Integración directa de eventos de geocercas en el mapa de telemetría.
  - Uso de geocercas para determinar estados operativos (parque, taller).
  - Contexto geográfico en el análisis de eventos y velocidades.

* **Alertas automáticas:**
  - Alertas configurables ligadas a eventos de geocercas.
  - Notificaciones por entrada/salida de zonas críticas.
  - Alertas por violaciones de geocercas.

---

## 14. REQUISITOS DE SISTEMA DE ALERTAS

El sistema deberá incluir un sistema de alertas configurable que permita:

* **Configuración de reglas de alerta:**
  - Definición de umbrales y condiciones para generar alertas.
  - Asignación de severidad a cada tipo de alerta.
  - Configuración de destinatarios por tipo de alerta.

* **Notificaciones automáticas:**
  - Notificaciones por correo electrónico.
  - Notificaciones push (si el sistema lo soporta).
  - Resúmenes diarios programados.

* **Gestión de alertas:**
  - Dashboard de alertas con estadísticas.
  - Historial completo de alertas.
  - Resolución e ignorado de alertas.
  - Filtros por tipo, severidad, vehículo y fecha.

* **Alertas predefinidas:**
  - Alertas automáticas por falta de archivos del día anterior.
  - Alertas por eventos críticos de estabilidad.
  - Alertas por excesos de velocidad graves.
  - Alertas por violaciones de geocercas.

---

## 15. REQUISITOS DE GESTIÓN DE MANTENIMIENTO

El sistema deberá incluir funcionalidades para la gestión del mantenimiento de la flota, incluyendo:

* **Tipos de mantenimiento:**
  - Mantenimiento preventivo (programado por tiempo o kilometraje).
  - Mantenimiento correctivo (tras averías o incidencias).
  - Mantenimiento predictivo (basado en análisis de datos y patrones).

* **Vista en calendario:**
  - Visualización de tareas de mantenimiento en calendario.
  - Filtros por vehículo, tipo de mantenimiento y estado.
  - Recordatorios automáticos de tareas próximas.

* **Historial de tareas:**
  - Registro completo de todas las tareas de mantenimiento realizadas.
  - Asociación de tareas con vehículos específicos.
  - Documentación de trabajos realizados y costes.

* **Integración con análisis:**
  - Recomendaciones de mantenimiento basadas en análisis de datos.
  - Alertas por necesidad de mantenimiento predictivo.
  - Correlación entre eventos de estabilidad y necesidades de mantenimiento.

---

## 16. REQUISITOS DE GESTIÓN DE USUARIOS Y SEGURIDAD

El sistema deberá permitir la gestión de usuarios con distintos niveles de acceso, garantizando que cada usuario acceda únicamente a la información y funcionalidades acordes a su perfil.

### 16.1. Sistema de Roles

El sistema deberá implementar al menos dos roles principales:

* **ADMIN (Administrador):**
  - Acceso total al sistema sin restricciones.
  - Gestión de organizaciones y usuarios.
  - Acceso a todos los módulos y funcionalidades.
  - Configuración global del sistema.
  - Acceso a base de conocimiento interna.

* **MANAGER (Gestor de Organización):**
  - Acceso limitado a su organización y flota.
  - Gestión de usuarios subordinados de su organización.
  - Acceso a módulos operativos (Dashboard, Operaciones, Reportes, Alertas).
  - Gestión de parques y talleres de su organización.
  - Sin acceso a datos de otras organizaciones.

### 16.2. Seguridad y Protección de Datos

El sistema deberá garantizar:

* **Confidencialidad:**
  - Autenticación mediante JWT (JSON Web Tokens) con cookies httpOnly.
  - Protección CSRF (Cross-Site Request Forgery) implementada.
  - Aislamiento completo de datos entre organizaciones (multi-tenancy).
  - Cifrado de datos sensibles en tránsito (HTTPS) y en reposo.

* **Integridad:**
  - Validación de permisos en backend para todas las operaciones.
  - Filtrado automático por organización en todas las consultas.
  - Registro de auditoría de acciones críticas.

* **Disponibilidad:**
  - Sistema robusto con manejo de errores.
  - Logging completo para diagnóstico y auditoría.
  - Backup automático de datos.

* **Cumplimiento normativo:**
  - Cumplimiento de normativa vigente en materia de protección de datos (RGPD).
  - Política de privacidad y términos de uso.
  - Derechos de acceso, rectificación y supresión de datos.

---

## 17. REQUISITOS DE PROCESAMIENTO DE ARCHIVOS

El sistema deberá permitir la subida y procesamiento automático de archivos de datos del vehículo, incluyendo:

* **Formatos soportados:**
  - Archivos CSV con datos de estabilidad.
  - Archivos CSV con datos GPS.
  - Archivos CSV con datos de rotativo.
  - Identificación automática del tipo de archivo.

* **Procesamiento automático:**
  - Detección automática de sesiones en los archivos (basada en gaps temporales).
  - Correlación temporal entre archivos GPS, Estabilidad y Rotativo.
  - Validación de integridad de datos.
  - Extracción automática de ID de vehículo desde el nombre del archivo.

* **Gestión de vehículos:**
  - Creación automática de vehículos si no existen.
  - Asociación de archivos a sesiones por día, hora e ID.
  - Validación de datos y reporte de errores (archivos sin ID, duplicados, corruptos).

* **Métodos de subida:**
  - Subida mediante formulario web.
  - Subida mediante FTP (opcional).
  - Procesamiento en segundo plano para archivos grandes.

---

## 18. REQUISITOS DE ESCALABILIDAD Y EVOLUCIÓN

El sistema deberá diseñarse de forma que permita su evolución y ampliación, tanto en número de vehículos como en volumen de datos y funcionalidades, adaptándose a las necesidades futuras del organismo contratante sin requerir una reimplantación completa.

### 18.1. Escalabilidad

El sistema deberá soportar:

* **Escalabilidad horizontal:**
  - Arquitectura modular que permita añadir nuevos módulos sin afectar los existentes.
  - Base de datos optimizada con índices para consultas eficientes.
  - Procesamiento por lotes para grandes volúmenes de datos.
  - Sistema de paginación en consultas para evitar sobrecarga.

* **Escalabilidad de datos:**
  - Almacenamiento eficiente de grandes volúmenes de datos GPS y CAN.
  - Compresión y optimización de datos históricos.
  - Sistema de cache para mejorar rendimiento de consultas frecuentes.

* **Escalabilidad de usuarios:**
  - Soporte multi-organización con aislamiento completo.
  - Sistema de roles extensible.
  - Gestión eficiente de permisos granulares.

### 18.2. Evolución

El sistema deberá permitir:

* Añadir nuevas funcionalidades sin modificar las existentes.
* Integración con sistemas externos mediante APIs REST.
* Actualizaciones incrementales sin interrupción del servicio.
* Migración de datos sin pérdida de información.

---

## 19. REQUISITOS TÉCNICOS DE DESARROLLO

### 19.1. Arquitectura del Sistema

El sistema deberá implementar una arquitectura de tres capas:

* **Capa de Presentación:**
  - Framework React 18+ con TypeScript.
  - Interfaz de usuario responsive y moderna.
  - Framework CSS Tailwind para estilos.
  - Librerías de mapas: Leaflet + TomTom.
  - Librerías de gráficas: Recharts.

* **Capa de Servicios:**
  - Backend Node.js 20+ con Express 4.
  - Lenguaje TypeScript para type-safety.
  - API RESTful con endpoints documentados.
  - Autenticación y autorización robusta.

* **Capa de Persistencia:**
  - Base de datos PostgreSQL 14+ con extensión PostGIS para datos geoespaciales.
  - ORM Prisma para gestión de modelos y migraciones.
  - Almacenamiento de archivos en AWS S3 o sistema de archivos local.

### 19.2. Integraciones Externas

El sistema deberá integrarse con:

* **Servicios de mapas:**
  - TomTom para obtención de límites de velocidad según tipo de vía.
  - Leaflet para visualización de mapas interactivos.

* **Servicios de geocercas:**
  - Radar.com o similar para gestión de geocercas (parques, talleres).

* **Servicios de IA:**
  - OpenAI GPT-4 o similar para análisis asistido por IA y generación de narrativas.

* **Servicios de almacenamiento:**
  - AWS S3 para almacenamiento de archivos con cifrado SSE-KMS.

### 19.3. Calidad del Código

El sistema deberá cumplir:

* **Testing:**
  - Tests automatizados con cobertura mínima del 70%.
  - Tests unitarios, de integración y end-to-end.
  - Framework Jest para backend, React Testing Library para frontend.

* **Documentación:**
  - Documentación técnica completa del código.
  - Documentación de APIs (endpoints, parámetros, respuestas).
  - Guías de usuario para cada módulo.
  - Documentación de arquitectura y decisiones técnicas.

* **Mantenibilidad:**
  - Código limpio y bien estructurado.
  - TypeScript estricto sin uso de `any` sin justificación.
  - Logging estructurado con niveles (DEBUG, INFO, WARN, ERROR).
  - Manejo de errores robusto.

---

## 20. REQUISITOS MÍNIMOS DE INFRAESTRUCTURA Y ALOJAMIENTO

El sistema software deberá desplegarse sobre una infraestructura que garantice un rendimiento adecuado, disponibilidad y capacidad suficiente para el tratamiento y análisis de los datos.

### 20.1. Requisitos Mínimos de Hardware

La infraestructura propuesta deberá cumplir, como mínimo, los siguientes requisitos:

* **Procesamiento:**
  - Mínimo de 4 núcleos de CPU virtual (vCPU).
  - Procesador de 64 bits.

* **Memoria:**
  - Mínimo de 16 GB de memoria RAM.
  - Memoria adicional recomendada para cache y procesamiento de grandes volúmenes.

* **Almacenamiento:**
  - Mínimo de 200 GB de espacio en disco basado en tecnología NVMe o equivalente.
  - Espacio adicional para backups y logs.

* **Ancho de banda:**
  - Mínimo de 16 TB de transferencia de datos mensual.
  - Conexión estable con baja latencia.

### 20.2. Requisitos de Software

* **Sistema Operativo:**
  - Linux (Ubuntu 20.04 LTS o superior recomendado).
  - Soporte para Windows Server (opcional para desarrollo).

* **Base de Datos:**
  - PostgreSQL 14 o superior.
  - Extensión PostGIS instalada y configurada.

* **Runtime:**
  - Node.js 20 LTS o superior.
  - Gestor de procesos PM2 o similar.

* **Servidor Web:**
  - Nginx como reverse proxy (recomendado).
  - Certificado SSL/TLS para HTTPS.

### 20.3. Escalabilidad y Disponibilidad

La infraestructura deberá dimensionarse de forma que permita:

* El correcto funcionamiento del sistema en condiciones normales de uso.
* El crecimiento futuro en número de vehículos y volumen de datos.
* Alta disponibilidad con tiempo de actividad objetivo del 99% o superior.
* Backup automático de base de datos con retención configurable.
* Plan de recuperación ante desastres.

---

## 21. REQUISITOS DE DESPLIEGUE Y CONFIGURACIÓN

### 21.1. Métodos de Despliegue

El sistema deberá soportar múltiples métodos de despliegue:

* **Despliegue en servidor físico o VPS:**
  - Scripts de instalación automatizados.
  - Configuración mediante variables de entorno.
  - Documentación completa de despliegue.

* **Despliegue mediante Docker (opcional):**
  - Docker Compose para orquestación.
  - Imágenes Docker optimizadas.
  - Configuración mediante archivos de entorno.

* **Despliegue mediante CI/CD (opcional):**
  - Integración con GitHub Actions o similar.
  - Despliegue automático tras commits.
  - Scripts de verificación post-despliegue.

### 21.2. Configuración Inicial

El sistema deberá incluir:

* Script de inicio único que automatice la configuración inicial.
* Verificación automática de requisitos previos.
* Configuración de base de datos y migraciones automáticas.
* Creación de usuario administrador inicial.
* Configuración de variables de entorno con valores por defecto seguros.

---

## 22. REQUISITOS DE FORMACIÓN Y DOCUMENTACIÓN

### 22.1. Documentación Técnica

El sistema deberá incluir documentación técnica completa:

* **Documentación de arquitectura:**
  - Diagramas de arquitectura del sistema.
  - Descripción de módulos y componentes.
  - Flujos de datos y procesos.

* **Documentación de APIs:**
  - Listado completo de endpoints REST.
  - Parámetros, respuestas y códigos de error.
  - Ejemplos de uso.

* **Documentación de base de datos:**
  - Modelo de datos completo.
  - Descripción de tablas y relaciones.
  - Índices y optimizaciones.

### 22.2. Documentación de Usuario

El sistema deberá incluir:

* **Guías de usuario:**
  - Manual de uso para cada módulo principal.
  - Guías paso a paso para tareas comunes.
  - Capturas de pantalla y ejemplos.

* **Guías de administración:**
  - Configuración del sistema.
  - Gestión de usuarios y permisos.
  - Resolución de problemas comunes.

### 22.3. Formación

El proveedor deberá ofrecer:

* Sesiones de formación para administradores del sistema.
* Sesiones de formación para usuarios finales.
* Material de formación (presentaciones, videos, documentación).
* Soporte durante el período de implantación.

---

## 23. REQUISITOS DE MANTENIMIENTO Y SOPORTE

### 23.1. Mantenimiento Correctivo

El proveedor deberá ofrecer:

* Corrección de errores críticos en un plazo máximo de 24 horas.
* Corrección de errores no críticos en un plazo máximo de 5 días hábiles.
* Actualizaciones de seguridad cuando sea necesario.

### 23.2. Mantenimiento Evolutivo

El proveedor deberá ofrecer:

* Actualizaciones periódicas del sistema.
* Nuevas funcionalidades según roadmap acordado.
* Mejoras de rendimiento y optimizaciones.

### 23.3. Soporte Técnico

El proveedor deberá ofrecer:

* Canal de soporte técnico (email, teléfono, sistema de tickets).
* Horario de soporte definido (ej: L-V 9:00-18:00).
* Tiempos de respuesta acordados según criticidad.
* Documentación de troubleshooting y resolución de problemas comunes.

---

## 24. CRITERIOS DE ACEPTACIÓN

El sistema se considerará aceptado cuando cumpla los siguientes criterios:

### 24.1. Funcionalidad

* Todos los requisitos funcionales descritos en las secciones 4 a 17 estén implementados y funcionando correctamente.
* Todos los módulos principales sean accesibles y operativos.
* Las integraciones externas funcionen correctamente.
* Los reportes PDF se generen correctamente con todos los elementos requeridos.

### 24.2. Rendimiento

* Los tiempos de respuesta de la API sean inferiores a 500ms para el percentil 95 (p95).
* Las consultas de dashboard se completen en menos de 2 segundos.
* El procesamiento de archivos se complete en tiempo razonable (definido según tamaño).
* El sistema soporte al menos 50 usuarios concurrentes sin degradación significativa.

### 24.3. Seguridad

* El sistema pase una auditoría de seguridad básica.
* Todos los endpoints estén protegidos con autenticación y autorización.
* El aislamiento multi-organización funcione correctamente.
* Los datos sensibles estén cifrados en tránsito y en reposo.

### 24.4. Calidad

* La cobertura de tests sea al menos del 70%.
* No existan errores críticos o bloqueantes.
* La documentación esté completa y actualizada.
* El código cumpla con estándares de calidad acordados.

### 24.5. Pruebas de Aceptación

El proveedor deberá realizar:

* Pruebas de aceptación en entorno de pruebas con datos reales.
* Demostración de todas las funcionalidades principales.
* Validación de rendimiento con carga simulada.
* Verificación de seguridad y cumplimiento normativo.

---

## 25. CONCLUSIÓN

El sistema solicitado deberá constituir una herramienta integral para el análisis operativo, la gestión de flota, la formación basada en datos reales y la mejora continua de la seguridad y eficiencia en la gestión de vehículos de emergencia.

El cumplimiento de los requisitos establecidos en el presente pliego será condición indispensable para la aceptación de las ofertas presentadas.

El sistema deberá estar diseñado con criterios de calidad, seguridad, escalabilidad y mantenibilidad que garanticen su viabilidad a largo plazo y su adaptación a las necesidades futuras del organismo contratante.

---

**FIN DEL PLIEGO DE PRESCRIPCIONES TÉCNICAS**

---

*Documento generado basado en las funcionalidades implementadas en DobackSoft StabilSafe V3*  
*Versión del sistema: 3.0.0*  
*Fecha: Enero 2026*
