const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('desktop', Object.freeze({
  openFiles: options => ipcRenderer.invoke('dialog:open', options),
  saveFile: payload => ipcRenderer.invoke('file:save', payload),
  saveMany: payload => ipcRenderer.invoke('file:saveMany', payload),
  readFile: filePath => ipcRenderer.invoke('file:read', filePath),
  showInFolder: filePath => ipcRenderer.invoke('file:show', filePath),
  getPathForFile: file => webUtils.getPathForFile(file),
  officeToPdf: path => ipcRenderer.invoke('convert:office', path),
  htmlToPdf: path => ipcRenderer.invoke('convert:html', path),
  pdfToWord: payload => ipcRenderer.invoke('convert:word', payload),
  pdfToPowerPoint: payload => ipcRenderer.invoke('convert:pptx', payload),
  pdfToExcel: payload => ipcRenderer.invoke('convert:xlsx', payload),
  getFont: () => ipcRenderer.invoke('system:font'),
  getAssetPaths: () => ipcRenderer.invoke('system:assets'),
  pdfNative: payload => ipcRenderer.invoke('pdf:native', payload)
}));
