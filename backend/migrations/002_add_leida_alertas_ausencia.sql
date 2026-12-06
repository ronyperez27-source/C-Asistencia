-- CAH-55: estado de lectura de las alertas de ausencia.
-- Migración idempotente para SQL Server. No elimina ni recrea la tabla.

IF COL_LENGTH('dbo.alertas_ausencia', 'leida') IS NULL
BEGIN
    ALTER TABLE dbo.alertas_ausencia
    ADD leida BIT NOT NULL
        CONSTRAINT DF_alertas_ausencia_leida DEFAULT (0);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_alertas_ausencia_fecha_leida'
      AND object_id = OBJECT_ID('dbo.alertas_ausencia')
)
BEGIN
    CREATE INDEX IX_alertas_ausencia_fecha_leida
    ON dbo.alertas_ausencia(fecha, leida);
END;
