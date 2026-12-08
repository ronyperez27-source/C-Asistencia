IF OBJECT_ID('dbo.configuracion_descuento', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.configuracion_descuento (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        tipo_descuento VARCHAR(30) NOT NULL DEFAULT 'proporcional_tarifa',
        monto_por_minuto FLOAT NOT NULL DEFAULT 0.50,
        monto_falta FLOAT NOT NULL DEFAULT 0.00
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.configuracion_descuento)
BEGIN
    INSERT INTO dbo.configuracion_descuento (tipo_descuento, monto_por_minuto, monto_falta)
    VALUES ('proporcional_tarifa', 0.50, 0.00);
END;
