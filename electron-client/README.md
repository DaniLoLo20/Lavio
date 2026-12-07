# Lavio Time — Cliente Electron

Cliente ligero para computadoras o equipos administrados con **Lavio Time**.

## Inicio con un clic (Windows)
- Haz doble clic en **`start-client.bat`**: verifica Node.js (si falta, intenta instalarlo con `winget`), instala dependencias la primera vez y arranca el cliente.

## Generar `.exe` portable (para no instalar Node.js en las demás PCs)
- En tu PC principal ejecuta **`build-client.bat`**.
- Copia el archivo `.exe` generado en `dist\` a cada computadora del negocio y ábrelo directo.

## Uso en Linux
```bash
chmod +x start-client.sh
./start-client.sh
```

## Primera vinculación
1. **URL del servidor** (ej. `http://192.168.1.50:3001` en LAN o `https://tu-dominio.com` en VPS)
2. **Slug del negocio**
3. **Código del recurso** (ej. `PC01`)
4. **PIN de vinculación** de 6 dígitos (generado desde el panel **Lavio Time**)
