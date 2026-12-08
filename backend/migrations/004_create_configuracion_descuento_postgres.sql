CREATE TABLE IF NOT EXISTS configuracion_descuento (
    id SERIAL PRIMARY KEY,
    tipo_descuento VARCHAR(30) NOT NULL DEFAULT 'proporcional_tarifa',
    monto_por_minuto DOUBLE PRECISION NOT NULL DEFAULT 0.50,
    monto_falta DOUBLE PRECISION NOT NULL DEFAULT 0.00
);

INSERT INTO configuracion_descuento (tipo_descuento, monto_por_minuto, monto_falta)
SELECT 'proporcional_tarifa', 0.50, 0.00
WHERE NOT EXISTS (SELECT 1 FROM configuracion_descuento);
