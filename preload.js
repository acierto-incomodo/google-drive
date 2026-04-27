// preload.js
// Todos los APIs de Node.js están disponibles en el proceso de precarga.
// Tiene el mismo sandbox que una extensión de Chrome.
// Por razones de seguridad, es mejor exponer solo APIs específicas
// que tu renderizador necesita, en lugar de exponer todo el API de Node.js.

// Ejemplo de cómo exponer una función al proceso de renderizado:
// const { contextBridge, ipcRenderer } = require('electron');
// contextBridge.exposeInMainWorld('electronAPI', {
//   doSomething: () => ipcRenderer.invoke('some-action')
// });
