-- Asignación de turno a empleados (Bloque 2).
-- Equivalente idempotente para PostgreSQL (Render / Neon).

ALTER TABLE empleados
    ADD COLUMN IF NOT EXISTS turno_id INTEGER NULL REFERENCES turnos(id);
