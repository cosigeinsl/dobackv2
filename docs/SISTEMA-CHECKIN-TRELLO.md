# Sistema de Check-in y Reportes Semanales

Sistema para tracking de productividad personal con integración a Trello.

## 📋 Componentes

| Script | Descripción |
|--------|-------------|
| `trello-daily-checkin.ts` | Check-in matutino diario |
| `trello-weekly-report.ts` | Reporte semanal automático desde git |
| `trello-deliverables-sync.ts` | Sincronización de entregables del producto |

## 🔧 Configuración

### 1. Variables de entorno

Copiar y completar:

```bash
cp scripts/.env.trello.example scripts/.env.trello
```

Variables requeridas:

```env
TRELLO_API_KEY=tu_api_key
TRELLO_TOKEN=tu_token
TRELLO_BOARD_ID=id_del_board
```

### 2. Obtener credenciales de Trello

1. Ir a https://trello.com/power-ups/admin
2. Crear Power-Up o usar existente
3. Generar API Key y Token

## 🚀 Uso

### Check-in diario

**Modo interactivo** (pregunta por consola):

```bash
cd backend
npx ts-node ../scripts/trello-daily-checkin.ts
```

**Modo argumentos** (para automatización):

```bash
npx ts-node ../scripts/trello-daily-checkin.ts "Hoy: test DOBACK000" "Ninguno" "SÍ"
```

**Resultado:** Crea card en lista "Desarrollo - Antonio" con formato:

```
🌅 [2026-04-14] Check-in

Hoy voy a: Test DOBACK000 sesión 1
Bloqueador: Ninguno
Teletrabajo: SÍ
```

### Reporte semanal

**Semana actual** (lunes a domingo):

```bash
npx ts-node ../scripts/trello-weekly-report.ts
```

**Rango específico:**

```bash
npx ts-node ../scripts/trello-weekly-report.ts --from 2026-04-07 --to 2026-04-13
```

**Resultado:** Crea card en lista "Reportes Semanales" con:

- Total commits
- Features implementadas
- Bugs cerrados
- Check-ins de la semana
- Autores (si hay más de uno)

## 📅 Rutina sugerida

### Diario (8:00 AM)

```bash
npx ts-node scripts/trello-daily-checkin.ts
```

### Viernes (cierre de semana)

```bash
npx ts-node scripts/trello-weekly-report.ts
```

## 🔗 Integración con sistema existente

Los scripts de check-in y reporte semanal complementan al sistema de entregables existente:

| Sistema | Foco | Listas Trello |
|---------|------|---------------|
| **Entregables** (`trello-deliverables-sync.ts`) | Producto (vehículos, revisiones) | Revisión Diaria, Incidencias, Reportes Semanales |
| **Check-in** (`trello-daily-checkin.ts`) | Desarrollador (tu trabajo) | Desarrollo - Antonio |
| **Reporte** (`trello-weekly-report.ts`) | Desarrollador (resumen git) | Reportes Semanales |

## 📊 Informe mensual

Para generar un informe como el de abril 2026:

```bash
# Commits del mes
git log --since="2026-04-01" --oneline

# Estadísticas
git shortlog -sn --since="2026-04-01"

# Por día
git log --since="2026-04-01" --format="%ad" --date=short | sort | uniq -c
```

O ver el informe generado: `docs/INFORME-PRODUCTIVIDAD-ABRIL-2026.md`

## ⏰ Automatización (opcional)

### Cron job diario (Linux/Mac)

```bash
# Check-in a las 8:00 AM
0 8 * * * cd /path/to/dobackv2/backend && npx ts-node ../scripts/trello-daily-checkin.ts "Check-in automático" "Ninguno" "Verificar"
```

### GitHub Actions

```yaml
name: Daily Check-in Reminder
on:
  schedule:
    - cron: '0 8 * * 1-5'  # Lunes a viernes a las 8:00
jobs:
  reminder:
    runs-on: ubuntu-latest
    steps:
      - name: Send reminder
        run: echo "Recordatorio: Hacer check-in en Trello"
```

---

*Última actualización: 13/04/2026*
