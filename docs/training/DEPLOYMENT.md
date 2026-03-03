# Training Module — Deployment

## Variables de entorno

### Backend

| Variable | Descripción | Default | Producción |
|----------|-------------|---------|------------|
| `TRAINING_DEV_LOGIN` | Habilita endpoint `/auth/dev-login` y login manual | `false` | **false** |
| `DATABASE_URL` | Conexión PostgreSQL (existente) | — | — |
| `JWT_SECRET` | Firma del token training (usa el mismo que auth principal) | — | — |
| `REPORTS_DIR` | Directorio para PDFs generados | `./reports` | — |

### Frontend

| Variable | Descripción | Default |
|----------|-------------|---------|
| `VITE_TRAINING_DEV_LOGIN` | Muestra botón "Modo pruebas" en Kiosk | `false` |
| `VITE_API_URL` | URL base API (existente) | `http://localhost:9998` en dev |

## Configuración

### Backend (`backend/src/config/env.ts`)

```typescript
TRAINING_DEV_LOGIN: z.string().transform((v) => v === 'true').default('false')
// config.training.devLoginEnabled
```

### Rutas

- Endpoint `POST /auth/dev-login` **solo se monta** si `config.training.devLoginEnabled === true`
- Si flag OFF → el endpoint no existe → 404 automático

## Puertos (fijos)

| Servicio | Puerto |
|----------|--------|
| Backend | 9998 |
| Frontend | 5174 |

## Docker / Infraestructura

- **No se crean nuevos contenedores**
- Training se integra en el backend y frontend existentes
- Mismo build, mismo dist
- Nginx: no modificar salvo fallo real en prod

## Seeds (carga inicial)

```bash
cd backend && npx prisma db seed
```

Crea:
- Rutas R1..R20
- 1 instructor (identifier: instructor-1)
- 1 admin (identifier: admin-training-1)
- 2 alumnos (167, 102)
- RFID: dummy-rfid-167, dummy-rfid-102
- Vehículo formación para org formacion/demo

## Checklist pre-producción

- [ ] `TRAINING_DEV_LOGIN=false` (o no definido)
- [ ] `VITE_TRAINING_DEV_LOGIN` no definido o false
- [ ] Migración Prisma aplicada
- [ ] Seeds ejecutados (o datos cargados manualmente)
- [ ] REPORTS_DIR accesible para PDFs
