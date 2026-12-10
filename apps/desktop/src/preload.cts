// Preload em CommonJS: com `sandbox: true` o Electron não carrega preload ESM.
// Expõe só três chamadas; o valor de uma chave nunca volta para a página.
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('meuEditorDesktop', {
  secrets: {
    status: () => ipcRenderer.invoke('desktop:secrets:status'),
    set: (name: string, value: string) => ipcRenderer.invoke('desktop:secrets:set', name, value),
    remove: (name: string) => ipcRenderer.invoke('desktop:secrets:set', name, null)
  }
})
