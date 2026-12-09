/** Tela de abertura enquanto API e web sobem: o usuário vê o que está acontecendo (H1). */
export function splashHtml(): string {
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Meu Editor</title>
<style>
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
  body { margin: 0; height: 100vh; display: grid; place-items: center;
    background: Canvas; color: CanvasText; }
  main { text-align: center; }
  h1 { font-size: 20px; font-weight: 600; margin: 0 0 8px; }
  p { margin: 0; opacity: .7; font-size: 14px; }
  .bar { width: 220px; height: 4px; margin: 20px auto 0; border-radius: 2px;
    background: color-mix(in srgb, CanvasText 12%, transparent); overflow: hidden; }
  .bar::after { content: ''; display: block; width: 40%; height: 100%;
    background: CanvasText; opacity: .6; animation: slide 1.2s ease-in-out infinite; }
  @keyframes slide { from { transform: translateX(-100%) } to { transform: translateX(250%) } }
  @media (prefers-reduced-motion: reduce) { .bar::after { animation: none; width: 100%; } }
</style></head>
<body><main role="status" aria-live="polite">
  <h1>Meu Editor</h1>
  <p id="status">Iniciando…</p>
  <div class="bar" aria-hidden="true"></div>
</main></body></html>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}
