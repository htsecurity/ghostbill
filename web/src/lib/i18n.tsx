import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'es' | 'en';

const es = {
  tagline: 'La factura de API que tu suscripción te oculta',
  language: 'Idioma',
  'range.label': 'Periodo',
  'range.7d': '7 días',
  'range.30d': '30 días',
  'range.90d': '90 días',
  'range.ytd': 'Este año',
  'range.all': 'Todo',
  'tools.label': 'Herramientas',
  'live.label': 'En directo',
  'live.updated': 'Actualizado {ago}',
  'live.refreshing': 'Actualizando…',
  'demo.banner': 'Datos de demostración. Ejecuta ghostbill sin --demo para ver los tuyos.',

  'hero.lead': 'Si todo esto lo pagaras por API, la factura sería de',
  'hero.paid': 'Has pagado {paid} entre suscripciones y API.',
  'hero.multiplier': 'Tu suscripción te devuelve {x} veces lo que cuesta.',
  'hero.cheaper': 'En este periodo te habría salido {diff} más barato pagar por API.',
  'hero.noPlan': 'No tienes suscripción activa: esto es lo que has gastado de verdad.',
  'hero.empty': 'No hay actividad en este periodo.',
  'stat.tokens': 'Tokens',
  'stat.requests': 'Peticiones',
  'stat.perDay': 'Media diaria a precio API',
  'stat.cache': 'Ahorro gracias a la caché',

  'receipt.label': 'Factura fantasma',
  'receipt.title': 'FACTURA FANTASMA',
  'receipt.period': 'Periodo',
  'receipt.requests': '{n} peticiones',
  'receipt.tokens': '{n} tokens',
  'receipt.subtotal': 'TOTAL PRECIO API',
  'receipt.plan': '{name}, {days} d',
  'receipt.perToken': 'Pagado por token',
  'receipt.youPaid': 'HAS PAGADO',
  'receipt.saved': 'TE AHORRAS',
  'receipt.overpaid': 'PAGAS DE MÁS',
  'receipt.thanks': 'Gracias por no pagar por token.',
  'receipt.empty': 'Nada que facturar en este periodo.',
  'stamp.covered': 'CUBIERTO',
  'stamp.check': 'REVISA TU PLAN',
  'stamp.paid': 'PAGADO',
  'share.button': 'Compartir factura',
  'share.title': 'Comparte tu factura fantasma',
  'share.desc': 'La imagen solo lleva totales: ni proyectos ni sesiones.',
  'share.rendering': 'Preparando la imagen…',
  'share.preview': 'Vista previa: {amount} a precio de API, {paid} pagados.',
  'share.download': 'Descargar PNG',
  'share.copy': 'Copiar imagen',
  'share.copied': 'Copiada. Pégala donde quieras.',
  'share.copyFailed': 'Este navegador no deja copiar imágenes. Descárgala.',
  'share.renderFailed': 'No se pudo crear la imagen. Recarga la página y prueba otra vez.',
  'share.close': 'Cerrar',
  'card.lead': 'Si todo esto lo pagara por API, la factura sería de',
  'card.covered': 'He pagado {paid}. Mi suscripción me devuelve {x} veces lo que cuesta.',
  'card.overpaid': 'He pagado {paid}. Pagando por token me habría salido más barato.',
  'card.paid': 'He pagado {paid}.',
  'card.noPlan': 'He pagado {paid} por token.',
  'card.cta': 'Mide la tuya: github.com/htsecurity/ghostbill',
  'privacy.toggle': 'Ocultar proyectos',
  'privacy.hint': 'Cambia los nombres de proyecto por «Proyecto 1, 2…» para hacer capturas',
  'privacy.project': 'Proyecto {n}',

  'cumulative.title': 'Precio de API frente a lo que pagas',
  'cumulative.desc': 'Acumulado día a día en el periodo elegido.',
  'cumulative.api': 'Precio de API',
  'cumulative.plan': 'Tu suscripción',
  'daily.title': 'Coste diario por herramienta',
  'daily.desc': 'A precio de API, aunque lo cubra tu suscripción.',
  'view.chart': 'Gráfico',
  'view.table': 'Tabla',
  'table.date': 'Día',
  'table.total': 'Total',

  'mix.title': 'En qué se van los tokens',
  'mix.tokens': 'Tokens',
  'mix.cost': 'Coste',
  'tok.input': 'Entrada',
  'tok.output': 'Salida',
  'tok.cacheRead': 'Lectura de caché',
  'tok.cacheWrite': 'Escritura de caché',
  'mix.insight': 'Las lecturas de caché son el {tokens} de los tokens, pero solo el {cost} del coste.',
  'mix.saved': 'Sin caché, este periodo costaría {amount} más.',
  'mix.reasoning': '{n} tokens de salida fueron razonamiento.',

  'models.title': 'Modelos',
  'projects.title': 'Proyectos',
  'ranked.more': '{n} más',
  'ranked.requests': '{n} peticiones',

  'calendar.title': 'Los últimos 12 meses',
  'calendar.desc': 'Coste diario a precio de API.',
  'calendar.less': 'Menos',
  'calendar.more': 'Más',
  'hours.title': 'Cuándo trabajas',
  'hours.desc': 'Peticiones por día de la semana y hora, en tu zona horaria.',
  'weekday.short': 'L,M,X,J,V,S,D',
  'weekday.long': 'Lunes,Martes,Miércoles,Jueves,Viernes,Sábado,Domingo',
  'hours.peak': 'Hora punta',
  'hours.weekend': 'Fines de semana',
  'hours.night': 'De noche (22–6 h)',

  'sessions.title': 'Sesiones más caras',
  'sessions.project': 'Proyecto',
  'sessions.tool': 'Herramienta',
  'sessions.model': 'Modelo',
  'sessions.start': 'Inicio',
  'sessions.duration': 'Duración',
  'sessions.requests': 'Peticiones',
  'sessions.tokens': 'Tokens',
  'sessions.cost': 'Precio API',
  'sessions.empty': 'Sin sesiones en este periodo.',

  'plans.title': 'Tus suscripciones',
  'plans.desc': 'Detectadas a partir de Claude Code y Codex. Cámbialas si pagas otra cosa; se guardan solo en tu equipo.',
  'plans.anthropic': 'Anthropic (Claude Code, Cowork)',
  'plans.openai': 'OpenAI (Codex)',
  'plans.active': 'Pago una suscripción',
  'plans.inactive': 'Pago por token (API)',
  'plans.name': 'Plan',
  'plans.price': 'Precio al mes (USD)',
  'plans.custom': 'Otro',
  'plans.save': 'Guardar cambios',
  'plans.saving': 'Guardando…',
  'plans.saved': 'Cambios guardados',
  'plans.error': 'No se pudo guardar: {msg}',
  'plans.detected': 'Detectado',
  'plans.unpriced': 'Indica cuánto pagas por {name} para comparar.',
  'plans.demo': 'Modo demo: los cambios se aplican pero no se guardan en disco.',

  'sources.title': 'De dónde salen los datos',
  'sources.found': '{files} archivos, {events} peticiones',
  'sources.dupes': '{n} registros duplicados descartados',
  'sources.missing': 'No encontrado en este equipo',
  'sources.error': 'Error al leer: {msg}',
  'sources.plan': 'Cubierto por {plan}',
  'sources.unmeasurable':
    'Lo que no se puede medir: los chats de claude.ai, ChatGPT y sus apps de escritorio no guardan el uso de tokens en tu equipo.',

  'unpriced.note': 'Sin precio conocido (no suman coste): {list}.',
  'footer.prices': 'Precios de API de LiteLLM, {origin} {date}.',
  'footer.origin.live': 'descargados',
  'footer.origin.cache': 'en caché desde',
  'footer.origin.snapshot': 'copia incluida del',
  'footer.privacy': 'Todo se calcula en tu equipo. ghostbill no envía tus datos a ningún sitio.',

  'scan.title': 'Leyendo tus registros',
  'scan.progress': '{done} de {total} archivos',
  'scan.hint': 'La primera lectura tarda unos segundos. Las siguientes solo leen lo nuevo.',
  'error.title': 'No se pudo cargar el informe',
  'error.retry': 'Reintentar',
  'empty.title': 'No hemos encontrado registros de herramientas de IA en este equipo',
  'empty.body': 'ghostbill lee los registros locales de Claude Code, Claude Cowork, Codex y OpenCode. Para ver cómo queda, prueba:',
} as const;

export type MessageKey = keyof typeof es;

const en: Record<MessageKey, string> = {
  tagline: 'The API bill your subscription is hiding',
  language: 'Language',
  'range.label': 'Period',
  'range.7d': '7 days',
  'range.30d': '30 days',
  'range.90d': '90 days',
  'range.ytd': 'This year',
  'range.all': 'All time',
  'tools.label': 'Tools',
  'live.label': 'Live',
  'live.updated': 'Updated {ago}',
  'live.refreshing': 'Refreshing…',
  'demo.banner': 'Demo data. Run ghostbill without --demo to see yours.',

  'hero.lead': 'Pay for all of this through the API and the bill would be',
  'hero.paid': 'You paid {paid} in subscriptions and API usage.',
  'hero.multiplier': 'Your subscription returns {x} times its price.',
  'hero.cheaper': 'This period, paying per token would have been {diff} cheaper.',
  'hero.noPlan': 'No active subscription: this is what you actually spent.',
  'hero.empty': 'No activity in this period.',
  'stat.tokens': 'Tokens',
  'stat.requests': 'Requests',
  'stat.perDay': 'Daily average at API prices',
  'stat.cache': 'Saved by prompt caching',

  'receipt.label': 'Ghost bill',
  'receipt.title': 'GHOST BILL',
  'receipt.period': 'Period',
  'receipt.requests': '{n} requests',
  'receipt.tokens': '{n} tokens',
  'receipt.subtotal': 'TOTAL AT API PRICES',
  'receipt.plan': '{name}, {days} d',
  'receipt.perToken': 'Paid per token',
  'receipt.youPaid': 'YOU PAID',
  'receipt.saved': 'YOU SAVE',
  'receipt.overpaid': 'YOU OVERPAY',
  'receipt.thanks': 'Thank you for not paying per token.',
  'receipt.empty': 'Nothing to bill in this period.',
  'stamp.covered': 'COVERED',
  'stamp.check': 'CHECK YOUR PLAN',
  'stamp.paid': 'PAID',
  'share.button': 'Share the bill',
  'share.title': 'Share your ghost bill',
  'share.desc': 'The image only shows totals, never projects or sessions.',
  'share.rendering': 'Preparing the image…',
  'share.preview': 'Preview: {amount} at API prices, {paid} paid.',
  'share.download': 'Download PNG',
  'share.copy': 'Copy image',
  'share.copied': 'Copied. Paste it anywhere.',
  'share.copyFailed': "This browser can't copy images. Download it instead.",
  'share.renderFailed': "Couldn't create the image. Reload the page and try again.",
  'share.close': 'Close',
  'card.lead': 'If I paid for all of this through the API, the bill would be',
  'card.covered': 'I paid {paid}. My subscription returns {x} times its price.',
  'card.overpaid': 'I paid {paid}. Paying per token would have been cheaper.',
  'card.paid': 'I paid {paid}.',
  'card.noPlan': 'I paid {paid} per token.',
  'card.cta': 'Measure yours: github.com/htsecurity/ghostbill',
  'privacy.toggle': 'Hide projects',
  'privacy.hint': 'Replaces project names with "Project 1, 2…" for screenshots',
  'privacy.project': 'Project {n}',

  'cumulative.title': 'API price vs what you pay',
  'cumulative.desc': 'Running total across the selected period.',
  'cumulative.api': 'API price',
  'cumulative.plan': 'Your subscription',
  'daily.title': 'Daily cost by tool',
  'daily.desc': 'At API prices, even when your subscription covers it.',
  'view.chart': 'Chart',
  'view.table': 'Table',
  'table.date': 'Day',
  'table.total': 'Total',

  'mix.title': 'Where the tokens go',
  'mix.tokens': 'Tokens',
  'mix.cost': 'Cost',
  'tok.input': 'Input',
  'tok.output': 'Output',
  'tok.cacheRead': 'Cache reads',
  'tok.cacheWrite': 'Cache writes',
  'mix.insight': 'Cache reads are {tokens} of tokens but only {cost} of the cost.',
  'mix.saved': 'Without caching, this period would cost {amount} more.',
  'mix.reasoning': '{n} output tokens were reasoning.',

  'models.title': 'Models',
  'projects.title': 'Projects',
  'ranked.more': '{n} more',
  'ranked.requests': '{n} requests',

  'calendar.title': 'The last 12 months',
  'calendar.desc': 'Daily cost at API prices.',
  'calendar.less': 'Less',
  'calendar.more': 'More',
  'hours.title': 'When you work',
  'hours.desc': 'Requests by weekday and hour, in your time zone.',
  'weekday.short': 'Mo,Tu,We,Th,Fr,Sa,Su',
  'weekday.long': 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday',
  'hours.peak': 'Busiest hour',
  'hours.weekend': 'Weekends',
  'hours.night': 'At night (10 pm–6 am)',

  'sessions.title': 'Most expensive sessions',
  'sessions.project': 'Project',
  'sessions.tool': 'Tool',
  'sessions.model': 'Model',
  'sessions.start': 'Started',
  'sessions.duration': 'Duration',
  'sessions.requests': 'Requests',
  'sessions.tokens': 'Tokens',
  'sessions.cost': 'API price',
  'sessions.empty': 'No sessions in this period.',

  'plans.title': 'Your subscriptions',
  'plans.desc': 'Detected from Claude Code and Codex. Change them if you pay for something else; they are saved on this machine only.',
  'plans.anthropic': 'Anthropic (Claude Code, Cowork)',
  'plans.openai': 'OpenAI (Codex)',
  'plans.active': 'I pay a subscription',
  'plans.inactive': 'I pay per token (API)',
  'plans.name': 'Plan',
  'plans.price': 'Monthly price (USD)',
  'plans.custom': 'Other',
  'plans.save': 'Save changes',
  'plans.saving': 'Saving…',
  'plans.saved': 'Changes saved',
  'plans.error': 'Could not save: {msg}',
  'plans.detected': 'Detected',
  'plans.unpriced': 'Enter what you pay for {name} to compare.',
  'plans.demo': 'Demo mode: changes apply but are not written to disk.',

  'sources.title': 'Where the data comes from',
  'sources.found': '{files} files, {events} requests',
  'sources.dupes': '{n} duplicate records dropped',
  'sources.missing': 'Not found on this machine',
  'sources.error': 'Could not read: {msg}',
  'sources.plan': 'Covered by {plan}',
  'sources.unmeasurable':
    'What cannot be measured: claude.ai, ChatGPT and their desktop apps do not keep token usage on your machine.',

  'unpriced.note': 'No known price (not counted in cost): {list}.',
  'footer.prices': 'API prices from LiteLLM, {origin} {date}.',
  'footer.origin.live': 'fetched',
  'footer.origin.cache': 'cached since',
  'footer.origin.snapshot': 'bundled copy from',
  'footer.privacy': 'Everything is computed on your machine. ghostbill sends your data nowhere.',

  'scan.title': 'Reading your logs',
  'scan.progress': '{done} of {total} files',
  'scan.hint': 'The first read takes a few seconds. After that only new lines are read.',
  'error.title': 'Could not load the report',
  'error.retry': 'Retry',
  'empty.title': 'No AI tool logs found on this machine',
  'empty.body': 'ghostbill reads the local logs of Claude Code, Claude Cowork, Codex and OpenCode. To see what it looks like, try:',
};

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { es, en };
const STORAGE_KEY = 'ghostbill.lang';

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

interface I18n {
  lang: Lang;
  locale: string;
  setLang: (lang: Lang) => void;
  t: Translate;
}

const I18nContext = createContext<I18n | null>(null);

function initialLang(): Lang {
  const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
  if (saved === 'es' || saved === 'en') return saved;
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
  }, []);

  const value = useMemo<I18n>(() => {
    const messages = MESSAGES[lang];
    const t: Translate = (key, vars) =>
      messages[key].replace(/\{(\w+)\}/g, (match: string, name: string) => (vars?.[name] === undefined ? match : String(vars[name])));
    return { lang, locale: lang === 'es' ? 'es-ES' : 'en-US', setLang, t };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (ctx === null) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
