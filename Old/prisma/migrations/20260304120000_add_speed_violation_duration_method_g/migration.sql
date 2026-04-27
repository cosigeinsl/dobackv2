-- AlterTable: Duración Método G (conservador) para speed_violations
-- Suma de intervalos entre puntos GPS consecutivos que superaron el límite
ALTER TABLE "speed_violations" ADD COLUMN "durationConsecutiveIntervalsSeconds" INTEGER;
