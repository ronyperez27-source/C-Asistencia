-- CAH-55: estado de lectura de las alertas de ausencia.
-- Equivalente idempotente para PostgreSQL (Render / Neon).

ALTER TABLE alertas_ausencia
    ADD COLUMN IF NOT EXISTS leida BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS ix_alertas_ausencia_fecha_leida
    ON alertas_ausencia (fecha, leida);
