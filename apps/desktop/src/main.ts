import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron'
import type { MenuItemConstructorOptions } from 'electron'
import { DB_FILE, importDataDir, summarize, type DataSummary } from './data-import.js'
import { isSecretName, loadSecretsEnv, secretsStatus, setSecret } from './secrets.js'
import { freePort, startService, stopService, waitForHttp, type Service } from './services.js'
import { splashHtml } from './splash.js'
import { loadWindowState, trackWindowState } from './window-state.js'

/**
 * Instalado (electron-builder): API, web e skills vêm de `resources/` (scripts/stage.mjs) e os
 * dados ficam em `userData`. No repositório (`pnpm desktop`): código-fonte e `apps/api/data`.
 */
const PACKAGED = app.isPackaged
const PROD = PACKAGED || process.argv.includes('--prod')
const STARTUP_TIMEOUT_MS = PROD ? 60_000 : 180_000

const repoRoot = path.resolve(app.getAppPath(), '..', '..')
const resources = process.resourcesPath
// cwd da API: é onde ela procura `.opencode/` (skills dos assistentes) e o `.env`.
const apiDir = PACKAGED ? path.join(resources, 'project') : path.join(repoRoot, 'apps', 'api')
const apiArgs = PACKAGED
  ? [path.join(resources, 'api', 'server.mjs')]
  : ['--import', 'tsx', 'src/server.ts']
const webDir = PACKAGED ? path.join(resources, 'web', 'apps', 'web') : path.join(repoRoot, 'apps', 'web')
const logsDir = path.join(app.getPath('userData'), 'logs')
const windowStateFile = path.join(app.getPath('userData'), 'window-state.json')

/** No repositório, o mesmo diretório do `pnpm dev`: o desktop abre os projetos existentes. */
const dataDir =
  process.env.DATA_DIR ??
  (PACKAGED ? path.join(app.getPath('userData'), 'data') : path.join(repoRoot, 'apps', 'api', 'data'))

const services: Service[] = []
let mainWindow: BrowserWindow | null = null
let webOrigin = ''
let apiPort = 0
let apiService: Service | null = null
let quitting = false
// Reinício pedido pela tela de Configurações: a saída da API não é uma falha.
let restartingApi = false
let fatalShown = false

function setStatus(text: string) {
  const js = `document.getElementById('status').textContent = ${JSON.stringify(text)}`
  mainWindow?.webContents.executeJavaScript(js).catch(() => undefined)
}

function resolveBin(pkgDir: string, request: string) {
  const file = path.join(pkgDir, 'node_modules', request)
  if (!fs.existsSync(file)) throw new Error(`dependência ausente: ${file} (rode pnpm install)`)
  return file
}

function onServiceExit(name: string) {
  return (code: number | null) => {
    if (quitting || (name === 'api' && restartingApi)) return
    const service = services.find((item) => item.name === name)
    void reportFatal(
      `O serviço "${name}" parou inesperadamente (código ${code ?? '?'}).`,
      service?.tail() ?? ''
    )
  }
}

const apiUrl = () => `http://127.0.0.1:${apiPort}`

/** Sobe a API com as chaves guardadas em Configurações como variáveis de ambiente. */
function startApi() {
  const api = startService(
    {
      name: 'api',
      cwd: apiDir,
      args: apiArgs,
      env: { ...loadSecretsEnv(), PORT: String(apiPort), DATA_DIR: dataDir, NODE_ENV: 'production' },
      logFile: path.join(logsDir, 'api.log')
    },
    onServiceExit('api')
  )
  const index = services.findIndex((item) => item.name === 'api')
  if (index >= 0) services.splice(index, 1, api)
  else services.push(api)
  apiService = api
  return api
}

/**
 * Para a API, roda `whileStopped` (ex.: trocar a pasta de dados) e sobe de novo na mesma porta
 * (a web continua apontando para ela). A API volta mesmo se `whileStopped` falhar.
 */
async function restartApi<T>(whileStopped?: () => T): Promise<T | undefined> {
  const current = apiService
  restartingApi = true
  try {
    if (current && current.child.exitCode === null) {
      const exited = new Promise((resolve) => current.child.once('exit', resolve))
      stopService(current)
      await exited
    }
    try {
      return whileStopped?.()
    } finally {
      const api = startApi()
      await waitForHttp(`${apiUrl()}/health`, STARTUP_TIMEOUT_MS, () => api.child.exitCode === null)
    }
  } finally {
    restartingApi = false
  }
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const describe = (summary: DataSummary) =>
  `${plural(summary.contents, 'edição', 'edições')} e ${plural(summary.assets, 'arquivo', 'arquivos')}`

/**
 * Arquivo › Importar dados: traz edições e arquivos de outra pasta de dados (ex.: `apps/api/data`
 * do repositório) para este app. Os dados atuais vão para um backup; a pasta escolhida só é lida.
 */
async function importData() {
  const win = mainWindow
  if (!win || !webOrigin) return
  const picked = await dialog.showOpenDialog(win, {
    title: 'Escolha a pasta de dados do Meu Editor',
    buttonLabel: 'Importar desta pasta',
    properties: ['openDirectory']
  })
  const source = picked.filePaths[0]
  if (picked.canceled || !source) return

  const incoming = summarize(source)
  if (!incoming) {
    await dialog.showMessageBox(win, {
      type: 'warning',
      title: 'Meu Editor',
      message: 'Essa pasta não tem dados do Meu Editor.',
      detail: `Escolha a pasta que contém o arquivo ${DB_FILE}. No repositório, é apps/api/data.`,
      noLink: true
    })
    return
  }

  const current = summarize(dataDir)
  const replacing = current !== null && (current.contents > 0 || current.assets > 0)
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    title: 'Meu Editor',
    message: `Importar ${describe(incoming)}?`,
    detail: replacing
      ? `Os dados atuais deste app (${describe(current)}) serão substituídos. Eles ficam guardados numa pasta de backup ao lado da pasta de dados. A pasta escolhida não é alterada.`
      : 'A pasta escolhida não é alterada.',
    buttons: ['Importar', 'Cancelar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  })
  if (response !== 0) return

  await win.loadURL(splashHtml())
  setStatus('Importando dados…')
  try {
    const result = await restartApi(() => importDataDir(source, dataDir))
    await win.loadURL(`${webOrigin}/`)
    await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Meu Editor',
      message: 'Importação concluída.',
      detail: result?.backupDir
        ? `${describe(incoming)} importados. Os dados anteriores estão em:\n${result.backupDir}`
        : `${describe(incoming)} importados.`,
      noLink: true
    })
  } catch (err) {
    await win.loadURL(`${webOrigin}/`).catch(() => undefined)
    await dialog.showMessageBox(win, {
      type: 'error',
      title: 'Meu Editor',
      message: 'Não foi possível importar os dados.',
      detail: `${err instanceof Error ? err.message : String(err)}\n\nOs dados deste app continuam como estavam.`,
      noLink: true
    })
  }
}

async function startBackend() {
  const [freeApiPort, webPort] = await Promise.all([freePort(), freePort()])
  apiPort = freeApiPort
  webOrigin = `http://127.0.0.1:${webPort}`

  setStatus('Iniciando a API local…')
  const api = startApi()

  if (PROD && !fs.existsSync(path.join(webDir, '.next', 'BUILD_ID'))) {
    throw new Error('Build da web não encontrado. Rode "pnpm --filter @saas/app-web build" antes.')
  }
  // Instalado: servidor standalone do Next. No repositório: `next dev` ou `next start`.
  const webArgs = PACKAGED
    ? [path.join(webDir, 'server.js')]
    : [
      resolveBin(webDir, path.join('next', 'dist', 'bin', 'next')),
      PROD ? 'start' : 'dev',
      '-p',
      String(webPort),
      '-H',
      '127.0.0.1'
    ]
  const web = startService(
    {
      name: 'web',
      cwd: webDir,
      args: webArgs,
      env: {
        API_URL: apiUrl(),
        NEXT_TELEMETRY_DISABLED: '1',
        PORT: String(webPort),
        HOSTNAME: '127.0.0.1'
      },
      logFile: path.join(logsDir, 'web.log')
    },
    onServiceExit('web')
  )
  services.push(web)

  await waitForHttp(`${apiUrl()}/health`, STARTUP_TIMEOUT_MS, () => api.child.exitCode === null)
  setStatus(PROD ? 'Abrindo a interface…' : 'Compilando a interface (primeira vez demora)…')
  await waitForHttp(webOrigin, STARTUP_TIMEOUT_MS, () => web.child.exitCode === null)
}

function isAppUrl(url: string) {
  return webOrigin !== '' && url.startsWith(`${webOrigin}/`)
}

/**
 * Chaves de API pela tela de Configurações. Só páginas do próprio app chamam; a resposta diz
 * apenas se cada chave existe. Salvar ou remover reinicia a API para ela ler o novo ambiente.
 */
function registerSecretsIpc() {
  const fromApp = (event: Electron.IpcMainInvokeEvent) => isAppUrl(event.senderFrame?.url ?? '')
  ipcMain.handle('desktop:secrets:status', (event) => {
    if (!fromApp(event)) throw new Error('origem não permitida')
    return secretsStatus()
  })
  ipcMain.handle('desktop:secrets:set', async (event, name: unknown, value: unknown) => {
    if (!fromApp(event)) throw new Error('origem não permitida')
    if (!isSecretName(name)) throw new Error('chave desconhecida')
    if (value !== null && typeof value !== 'string') throw new Error('valor inválido')
    setSecret(name, value)
    await restartApi()
    return secretsStatus()
  })
}

function hardenWindow(win: BrowserWindow) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    // Arquivos do próprio app (ex.: /api/assets/:id/file) abrem numa janela do app;
    // qualquer outro link vai para o navegador padrão.
    if (isAppUrl(url)) return { action: 'allow' }
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // O Electron não mostra o diálogo do `beforeunload` (timeline não salva): sem isto a janela
  // simplesmente se recusaria a fechar.
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: 'Alterações não salvas',
      message: 'Há alterações não salvas nesta tela.',
      detail: 'Se sair agora, elas serão perdidas.',
      buttons: ['Sair sem salvar', 'Continuar editando'],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    })
    if (choice === 0) event.preventDefault()
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url) || url.startsWith('data:')) return
    event.preventDefault()
    if (/^https?:\/\//.test(url)) void shell.openExternal(url)
  })
}

function createWindow() {
  const state = loadWindowState(windowStateFile)
  const win = new BrowserWindow({
    ...state.bounds,
    minWidth: 960,
    minHeight: 640,
    title: 'Meu Editor',
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      preload: path.join(import.meta.dirname, 'preload.cjs')
    }
  })
  if (state.maximized) win.maximize()
  trackWindowState(win, windowStateFile)
  hardenWindow(win)
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    mainWindow = null
  })
  return win
}

async function reportFatal(message: string, details: string) {
  if (fatalShown) return
  fatalShown = true
  const { response } = await dialog.showMessageBox({
    type: 'error',
    title: 'Meu Editor',
    message,
    detail: details ? `Últimas linhas do log:\n\n${details.slice(-2000)}` : '',
    buttons: ['Tentar novamente', 'Abrir pasta de logs', 'Sair'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  })
  if (response === 1) void shell.openPath(logsDir)
  if (response === 0) {
    app.relaunch()
  }
  quitApp()
}

function quitApp() {
  app.quit()
}

function buildMenu() {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Arquivo',
      submenu: [
        { label: 'Importar dados de outra pasta…', click: () => void importData() },
        { type: 'separator' },
        { label: 'Abrir pasta de dados', click: () => void shell.openPath(dataDir) },
        { label: 'Abrir pasta de logs', click: () => void shell.openPath(logsDir) },
        { type: 'separator' },
        { label: 'Sair', role: 'quit' }
      ]
    },
    {
      label: 'Editar',
      submenu: [
        { label: 'Desfazer', role: 'undo' },
        { label: 'Refazer', role: 'redo' },
        { type: 'separator' },
        { label: 'Recortar', role: 'cut' },
        { label: 'Copiar', role: 'copy' },
        { label: 'Colar', role: 'paste' },
        { label: 'Selecionar tudo', role: 'selectAll' }
      ]
    },
    {
      label: 'Exibir',
      submenu: [
        {
          label: 'Voltar',
          accelerator: 'Alt+Left',
          click: () => mainWindow?.webContents.navigationHistory.goBack()
        },
        {
          label: 'Avançar',
          accelerator: 'Alt+Right',
          click: () => mainWindow?.webContents.navigationHistory.goForward()
        },
        { label: 'Recarregar', role: 'reload' },
        { type: 'separator' },
        { label: 'Tamanho original', role: 'resetZoom' },
        { label: 'Aumentar zoom', role: 'zoomIn' },
        { label: 'Diminuir zoom', role: 'zoomOut' },
        { type: 'separator' },
        { label: 'Tela cheia', role: 'togglefullscreen' },
        { label: 'Ferramentas do desenvolvedor', role: 'toggleDevTools' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  // `will-quit` só dispara depois que todas as janelas aceitaram fechar (ver will-prevent-unload).
  app.on('will-quit', () => {
    quitting = true
    services.forEach(stopService)
  })
  app.on('window-all-closed', () => quitApp())

  app.whenReady().then(async () => {
    // Só o microfone (para gravar a voz dos avatares), e só para a página do próprio editor;
    // câmera, localização e notificações continuam recusadas.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
      if (permission === 'media') {
        const types = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
        const fromEditor = Boolean(webOrigin) && details.requestingUrl.startsWith(`${webOrigin}/`)
        callback(fromEditor && types.length > 0 && types.every((type) => type === 'audio'))
        return
      }
      callback(permission === 'clipboard-sanitized-write' || permission === 'fullscreen')
    })
    buildMenu()
    registerSecretsIpc()
    mainWindow = createWindow()
    await mainWindow.loadURL(splashHtml())
    try {
      await startBackend()
      await mainWindow?.loadURL(`${webOrigin}/`)
    } catch (err) {
      const tail = services.map((item) => `[${item.name}]\n${item.tail()}`).join('\n\n')
      await reportFatal(err instanceof Error ? err.message : String(err), tail)
    }
  })
}
