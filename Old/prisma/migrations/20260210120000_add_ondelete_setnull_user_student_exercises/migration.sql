-- User.organizationId: ON DELETE SET NULL (permite borrar Organization sin fallar, usuarios quedan sin org)
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_organizationId_fkey";
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" 
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- student_exercises.reviewed_by: ON DELETE SET NULL (permite borrar User que revisó ejercicios)
ALTER TABLE "student_exercises" DROP CONSTRAINT IF EXISTS "student_exercises_reviewed_by_fkey";
ALTER TABLE "student_exercises" ADD CONSTRAINT "student_exercises_reviewed_by_fkey" 
  FOREIGN KEY (reviewed_by) REFERENCES "User"(id) ON DELETE SET NULL ON UPDATE NO ACTION;
