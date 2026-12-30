# ghostbill

**La factura de API que tu suscripción de IA te oculta.**

ghostbill lee los registros que tus herramientas de IA para programar ya guardan en tu equipo, cuenta cada token y pone precio a cada petición con las tarifas públicas de API. Así ves cuánto costaría el mismo trabajo pagando por token, cuánto pagas de verdad y en qué se van los tokens, en un panel animado que se abre en localhost. Nada sale de tu ordenador.

[Read in English](README.md)

![El panel de ghostbill cuenta hasta 2407 $ a precio de API mientras un ticket se imprime línea a línea y recibe el sello CUBIERTO: pagaste 220 $](docs/media/hero-es.gif)

El vídeo promocional de 77 segundos, en inglés (activa el sonido para oír la música):

https://github.com/user-attachments/assets/54d0a5d6-b6d8-42b2-b279-6b8aa6248dc7

También en YouTube: [ver el vídeo](https://www.youtube.com/watch?v=aDFvKjmByiI) · [canal htsecurity](https://www.youtube.com/@htsecuritygithub)

<sub>Las capturas y el vídeo usan datos sintéticos de `--demo`.</sub>

## Empezar

```bash
npx ghostbill
```

Lee tus registros (unos segundos la primera vez; después solo las líneas nuevas) y abre http://127.0.0.1:4317.

¿Quieres verlo antes de que lea nada? `npx ghostbill --demo` muestra datos sintéticos.

Necesita Node 22.13 o posterior. Si prefieres ejecutarlo desde el código:

```bash
git clone https://github.com/htsecurity/ghostbill.git
cd ghostbill
pnpm install
pnpm build
node dist/cli.js
```

## Qué muestra

- **La factura fantasma.** Un ticket que imprime el total de cada herramienta a precio de API, lo que cuesta tu suscripción en ese periodo y lo que te ahorras o pagas de más.
- **Precio de API frente a lo que pagas.** Los dos acumulados en el periodo que elijas (de 7 días a todo el historial).
- **Coste diario por herramienta.** En barras apiladas, o en tabla si prefieres los números.
- **En qué se van los tokens.** Entrada, salida, lecturas y escrituras de caché, por número de tokens y por coste, cuánto te ahorra la caché y cuántos tokens de salida fueron razonamiento.
- **Modelos y proyectos**, ordenados por precio de API.
- **Cuándo trabajas.** Un mapa de calor por día y hora con tu hora punta, el peso de los fines de semana y de la noche, y un calendario de 12 meses.
- **Las sesiones más caras**, con proyecto, modelo, duración y tokens.
- **Tus suscripciones.** Detectadas a partir de Claude Code y Codex, y editables desde el panel.
- **Comparte la factura.** Convierte el ticket en una imagen 2:1 (un PNG de 2560×1280) para descargarla o copiarla. Solo lleva totales, nunca proyectos ni sesiones.
- **Oculta los proyectos.** El botón del ojo en la cabecera cambia los nombres de proyecto por «Proyecto 1, 2…» en todo el panel, para que puedas hacer capturas sin miedo.
- **En directo.** Se actualiza cada minuto mientras la pestaña está abierta. Los filtros van en la URL, así que puedes guardar una vista en marcadores.
- En español e inglés. Respeta la preferencia de movimiento reducido.

![Acumulado del precio de API frente a la suscripción, coste diario por herramienta y reparto de tokens](docs/media/charts-en.png)

![Modelos, proyectos, mapa de calor por día y hora y calendario de 12 meses](docs/media/patterns-en.png)

## Herramientas compatibles

| Herramienta | Qué lee ghostbill |
|---|---|
| Claude Code | `~/.claude/projects/**/*.jsonl` (también `$CLAUDE_CONFIG_DIR` y `~/.config/claude`) |
| Claude Cowork (modo agente de la app de escritorio) | `~/Library/Application Support/Claude/local-agent-mode-sessions` en macOS, `%APPDATA%\Claude\…` en Windows |
| Codex CLI | `$CODEX_HOME/sessions` y `archived_sessions` (por defecto `~/.codex`) |
| OpenCode | `~/.local/share/opencode/opencode.db` y el formato JSON antiguo |

**Lo que no se puede medir:** los chats de claude.ai y ChatGPT, y sus apps de escritorio, no guardan el recuento de tokens en tu equipo, así que no se cuentan. Cursor, Gemini CLI y GitHub Copilot aún no están soportados. Se aceptan pull requests.

## De dónde salen los números

- **Los precios** vienen de la [lista pública de LiteLLM](https://github.com/BerriAI/litellm) (MIT). Se descarga como mucho una vez al día y se guarda en caché. El paquete incluye una copia para usar con `--offline` o si falla la descarga. El pie del panel indica cuál estás viendo.
- **Cada petición** se calcula por tipo de token (entrada, salida, lectura de caché, escritura de caché), con los tramos de contexto largo donde existen, el modo rápido de Claude a 2× y las búsquedas web a 10 $ cada 1000.
- **Manda el coste registrado.** Si una herramienta anota lo que costó una petición (OpenCode lo hace), se usa esa cifra. ghostbill solo estima cómo se reparte entre tipos de token.
- **Se descartan duplicados.** Las sesiones reanudadas y los subagentes registran el mismo mensaje más de una vez, así que las peticiones se deduplican por id de mensaje y de petición.
- **Las suscripciones se prorratean por día** (precio mensual × días ÷ 30,44), desde el primer día del periodo en que usaste herramientas de ese proveedor. Si ocultas una herramienta, su plan solo cuenta si otra herramienta visible lo sigue usando.
- **Los planes se detectan** con los campos de plan de `~/.claude.json` y con el tipo de plan que Codex escribe en sus propios registros. Los precios por defecto son los de tarifa (Claude Pro 20 $, Max 100 $ o 200 $; ChatGPT Plus 20 $, Pro 200 $). Business y Enterprise no tienen precio por defecto: escribe lo que pagas.

El «precio de API» es una estimación de lo que costarían esos mismos tokens a precio de tarifa. No es lo que te ha cobrado ningún proveedor.

## Privacidad

- Todo se ejecuta en tu equipo. El servidor solo escucha en 127.0.0.1 y rechaza cualquier petición cuyo `Host` u `Origin` no sea localhost, lo que bloquea ataques de DNS rebinding y peticiones desde otras webs.
- La única petición de red es la lista pública de precios de LiteLLM. `--offline` la evita.
- ghostbill nunca abre `~/.codex/auth.json` ni ningún otro archivo de credenciales. De `~/.claude.json` solo lee los campos del plan; tu email nunca entra en el informe.
- No se muestran ni se guardan prompts, respuestas ni código: solo recuentos de tokens, nombres de modelo, ids de sesión, rutas de proyecto y fechas.
- Archivos que escribe: una caché del escaneo y la lista de precios en `~/.cache/ghostbill/`, y tus ajustes de plan en `~/.config/ghostbill/config.json` (`%LOCALAPPDATA%` y `%APPDATA%` en Windows; puedes cambiarlos con `GHOSTBILL_CACHE_DIR` y `GHOSTBILL_CONFIG_DIR`).

## Línea de comandos

```
ghostbill [opciones]

  -p, --port <n>   Puerto del panel local (4317 por defecto; si está ocupado, el siguiente libre)
      --no-open    No abrir el navegador
      --json       Imprimir un resumen en JSON y salir (sin servidor)
      --offline    No descargar precios; usar la copia incluida
      --fresh      Ignorar la caché y volver a leer todos los registros
      --demo       Mostrar datos sintéticos (seguro para capturas)
  -v, --version    Mostrar la versión
  -h, --help       Mostrar la ayuda
```

La ayuda del propio comando está en inglés.

## Desarrollo

```bash
pnpm install
pnpm dev      # API en :4317 con --watch, interfaz con recarga en caliente en http://localhost:5173
pnpm build    # web/ → dist/web, CLI → dist/cli.js
pnpm check    # typecheck, eslint y vitest (antes pnpm build: un test ejecuta el CLI compilado)
node scripts/update-prices.mjs   # actualizar la copia de precios incluida
```

En [CONTRIBUTING.md](CONTRIBUTING.md) se explica cómo añadir una herramienta.

Hecho por [htsecurity](https://github.com/htsecurity). Mis otras aplicaciones están en [htsecurity.github.io](https://htsecurity.github.io/).

## Licencia

[MIT](LICENSE). Precios de LiteLLM (MIT). Tipografías: Bricolage Grotesque y Martian Mono (SIL Open Font License 1.1).

ghostbill no está afiliado a Anthropic, OpenAI ni al proyecto OpenCode. Los nombres de producto pertenecen a sus dueños.
