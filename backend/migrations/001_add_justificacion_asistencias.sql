-- CAH-10: campos de auditoría para justificación de asistencias.
-- Migración idempotente para SQL Server. No elimina ni recrea la tabla.

IF COL_LENGTH('dbo.asistencias', 'justificado') IS NULL
BEGIN
    ALTER TABLE dbo.asistencias
    ADD justificado BIT NOT NULL
        CONSTRAINT DF_asistencias_justificado DEFAULT (0);
END;

IF COL_LENGTH('dbo.asistencias', 'justificado_por_id') IS NULL
BEGIN
    ALTER TABLE dbo.asistencias
    ADD justificado_por_id INT NULL;
END;

IF COL_LENGTH('dbo.asistencias', 'fecha_justificacion') IS NULL
BEGIN
    ALTER TABLE dbo.asistencias
    ADD fecha_justificacion DATETIME NULL;
END;

IF COL_LENGTH('dbo.asistencias', 'motivo_justificacion') IS NULL
BEGIN
    ALTER TABLE dbo.asistencias
    ADD motivo_justificacion VARCHAR(255) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = 'FK_asistencias_usuarios_justificado'
)
BEGIN
    ALTER TABLE dbo.asistencias
    ADD CONSTRAINT FK_asistencias_usuarios_justificado
    FOREIGN KEY (justificado_por_id) REFERENCES dbo.usuarios(id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_asistencias_justificado_por_id'
      AND object_id = OBJECT_ID('dbo.asistencias')
)
BEGIN
    CREATE INDEX IX_asistencias_justificado_por_id
    ON dbo.asistencias(justificado_por_id);
END;
