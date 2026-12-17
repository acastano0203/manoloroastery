# Registro de tostión · Don Manolo

App web para registrar las tostiones de clientes, calcular el cobro, enviar a contabilidad y compartir la remisión en PDF por WhatsApp.

Stack: Vite + React + TypeScript, Tailwind CSS v4, React Router, Supabase (base de datos, auth y tiempo real).

## Puesta en marcha

1. Instala dependencias:
   ```bash
   npm install
   ```
2. Crea un proyecto en [supabase.com](https://supabase.com) y copia la URL y la anon key (Project Settings › API) en `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
3. Crea las tablas corriendo la migración:
   ```bash
   npx supabase login
   npx supabase link --project-ref <id-del-proyecto>
   npx supabase db push
   ```
   (O pega en el SQL Editor de Supabase, en orden, cada archivo de `supabase/migrations/`.)
4. Crea los usuarios del equipo en Supabase › Authentication › Users (correo + contraseña) y desactiva los registros públicos en Authentication › Sign In / Providers (*Allow new users to sign up*). Entran sin rol: un administrador se lo asigna en la app, en **Administración › Usuarios** (los usuarios que ya existían al aplicar la migración de roles quedan como administradores).
   Para que el administrador también pueda **crear usuarios desde la app**, publica la Edge Function (usa la llave de servicio, que nunca va al navegador):
   ```bash
   npx supabase functions deploy crear-usuario
   ```
   Para que funcione **¿Olvidaste tu contraseña?**, en Supabase › Authentication:
   - **URL Configuration**: *Site URL* = la dirección publicada de la app; en *Redirect URLs* agrega `https://<tu-dominio>/nueva-clave` y `http://localhost:5173/nueva-clave`.
   - **Emails › SMTP Settings**: configura un SMTP propio (Resend, Brevo, Gmail…). El correo de prueba de Supabase solo llega a miembros de la organización y envía muy pocos por hora.
5. Regenera los tipos (opcional, `src/types/database.ts` ya está escrito a mano según la migración):
   ```bash
   npx supabase gen types typescript --project-id <id-del-proyecto> > src/types/database.ts
   ```
6. Arranca:
   ```bash
   npm run dev
   ```

## Tablas

| Tabla | Qué guarda |
| --- | --- |
| `clientes` | **Ya no se usa.** Era la lista de clientes de la app; ahora se buscan en Siigo y los datos quedan en el lote. Se conserva porque los lotes de antes apuntan a ella (`lotes.cliente_id`, vacío en los nuevos). |
| `lotes` | El café de un cliente y su avance por etapas (Recibido → Trillado → Tostado → Empacado → Entregado): recepción, trilla, bolsas, entrega, estado de envío a Siigo y **los precios vigentes al guardar** (si después cambian los precios, los cobros pasados no cambian). Código `L-0001`. Antes se llamaba `registros`. |
| `tostiones` | Los baches de tostión de cada lote: gramos de entrada y salida, tiempos, curva de Artisan o foto. |
| `pagos` | Abonos de cada lote: fecha, valor y método (Efectivo, Bancolombia, Bold, Crédito). |
| `siigo_sesion` | El token de Siigo (24 h), para no pedir uno en cada consulta. Solo lo ve la Edge Function. |
| `configuracion` | Una sola fila: precios, rangos de alerta (humedad, trilla, merma), costo de gas por bache y usuario API de Siigo. |

Fotos y archivos de curva van en la carpeta privada `lotes` de Supabase Storage.

Todas con RLS. Cada usuario tiene un **rol** (`perfiles.rol_id`) y cada rol unos **permisos** (`rol_permisos`: tablero, nuevo lote, curvas, historial, clientes, configuración); el rol Administrador ve todo y administra roles y usuarios. Los permisos se cumplen en la base de datos con políticas restrictivas (`tiene_permiso()`), no solo en la app. Un usuario sin rol no ve nada. `user_id` guarda quién creó cada fila. Un lote enviado a Siigo sigue avanzando por etapas y recibiendo abonos, pero ya no se puede cambiar su cobro ni borrar (lo bloquea la base de datos). Un lote con abonos tampoco se puede borrar. Las tablas están en tiempo real: lo que se guarda en el computador aparece al instante en el celular.

## Pruebas

```bash
npm test          # cálculos (cobro, bolsas, mensajes)
npm run test:db   # aplica las migraciones en un Postgres en memoria y revisa datos, reglas y permisos
```

## Estructura

```
src/
  components/ui/       Botones, campos, avisos… genéricos
  components/layout/   Menú lateral, barra del celular, Layout
  features/
    auth/              Login y sesión
    configuracion/     Precios y conexión Siigo
    registros/         Lista, formulario, detalle, envío
    remision/          PDF, vista de WhatsApp y compartir
  pages/               Una página por ruta
  lib/                 Cliente de Supabase, formatos, utilidades
  types/database.ts    Tipos de la base de datos
supabase/migrations/   SQL de tablas y políticas
scripts/               Prueba de migraciones (npm run test:db)
```

## Cotización en Siigo

Al pulsar **Enviar** en un lote entregado, la Edge Function `siigo` crea una **cotización** en Siigo (no una factura): las libras tostadas (gramos tostados ÷ 500, a 2 decimales) con el servicio de torrefacción (`STORRE`), y cada bolsa o drip del lote con su código y precio de Siigo. El número de la cotización (p. ej. C-1-123) es el consecutivo de Siigo y se ve en el tablero y en la lista de enviados. La contadora la revisa en Siigo y la pasa a factura con **Facturar**, y se descuentan las bolsas del inventario de Siigo.

**Lo que va para la contadora** (se elige en el lote): la forma de pago (Efectivo, Bancolombia, Bold o Crédito) y la moneda. La cotización de Siigo no tiene observaciones ni medio de pago, así que la forma de pago va escrita en la descripción de la torrefacción. El tipo de factura (FV-1 o FV-2) lo elige la contadora en Siigo al facturar.

**IVA**: los precios traen el IVA incluido. Torrefacción y bolsa (empaque) al 19 %, bolsa de café tostado al 5 % (cada bolsa del lote se marca como una u otra). Como la cotización de Siigo no tiene «precio con IVA», a Siigo se le envía el precio sin IVA (hasta 6 decimales) con el impuesto de cada línea, y Siigo suma el IVA: el total queda igual al de la app. La app muestra el subtotal, el IVA por tarifa y el total. Las tarifas se cambian en Configuración y cada lote guarda las vigentes al guardarlo; los lotes de antes usan las de la configuración al enviarlos.

**Dólares**: si el lote es en USD se pide la tasa de cambio (pesos por dólar). La cotización va con moneda USD y esa tasa, los precios en dólares, y la descripción empieza con «FACTURAR EN USD · Tasa … · Total USD …». La app muestra el total en pesos y en dólares. La moneda USD debe estar activa en Siigo.

**Bolsas y drips**: al recibir y al empacar se eligen de una lista desplegable con los productos de Siigo que llevan inventario, con su precio y lo que queda en Siigo. Se guardan en `lotes.bolsas` con el precio de ese momento. Al **entregar** también se pueden agregar: hay una lista de café tostado (y demás productos de Siigo que no son bolsas), que entra al 5 %, y otra de bolsas y drips, al 19 %. La app ya no tiene precios de bolsas ni bodega propia: todo eso es de Siigo. Los lotes de antes conservan sus bolsas por tamaño (340 g, 500 g, 2.500 g, drip); si se envía uno de esos, pide elegir las bolsas otra vez de la lista de Siigo.

Un lote reabierto actualiza la misma cotización al reenviarlo (si Siigo no lo permite, crea otra que dice a cuál reemplaza), y reenviar no la duplica (`Idempotency-Key`). La cotización va **siempre a nombre del cliente** del lote, con su documento (CC o NIT), nunca como consumidor final: por eso el documento del cliente es obligatorio. Si el cliente no existe en Siigo, se crea con su nombre, documento, celular y correo, y con la dirección y ciudad (códigos DANE) de la configuración, porque Siigo las exige y la app no las pide. El correo es opcional.

**Configuración › Cotización en Siigo**: solo lo fijo — el servicio de torrefacción, las tarifas de IVA y los datos para crear en Siigo los clientes que no existan. El comprobante de cotización, el vendedor y el impuesto de Siigo de cada tarifa (IVA 19 % y 5 %) se toman solos si en Siigo hay uno; si hay varios, ahí se elige cuál. Se guarda en `public.configuracion`.

El token de Siigo dura 24 h: la función lo guarda en `public.siigo_sesion` y pide otro solo cuando vence. Si Siigo no responde (30 s en consultas, 120 s al crear la cotización, como recomienda Siigo), el lote queda en «Error» con el motivo y se puede reenviar; el resto de la app sigue funcionando.

Solo el usuario API y la llave van como secretos de la función (nunca en el navegador ni en el código). La lista está en [supabase/functions/.env.example](supabase/functions/.env.example). Al cambiar el código de la función hay que publicarla:
```bash
npx supabase db push                 # aplica las migraciones nuevas
npx supabase functions deploy siigo  # publica la función
```

Para que VS Code no marque errores de `Deno` en `supabase/functions`, instala la extensión **Deno** (`denoland.vscode-deno`, recomendada en `.vscode/extensions.json`) y Deno (`winget install DenoLand.Deno`). La carpeta ya está habilitada en `.vscode/settings.json`.

**Datos de la empresa** en el encabezado de remisiones, cuentas de cobro y reportes: se cambian en `supabase/functions/_shared/negocio.ts`; el logo de los PDF, en `supabase/functions/_shared/logo.ts`.

## Pendiente

- **Al publicar** (Vercel, Netlify…): configura que todas las rutas sirvan `index.html` (app de una sola página) y agrega las dos variables `VITE_SUPABASE_*`.
