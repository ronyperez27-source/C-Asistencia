-- Asignación de turno a empleados (Bloque 2).
-- Migración idempotente para SQL Server. No elimina ni recrea la tabla.

IF COL_LENGTH('dbo.empleados', 'turno_id') IS NULL
BEGIN
    ALTER TABLE dbo.empleados
    ADD turno_id INT NULL
        CONSTRAINT FK_empleados_turno_id REFERENCES dbo.turnos(id);
END;
