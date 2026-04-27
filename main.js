const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  Notification,
  dialog,
  shell,
} = require("electron");
const path = require("path");
const { autoUpdater } = require("electron-updater");
const log = require("electron-log"); // Para logging de electron-updater

// --- Configuración de Logging para electron-updater ---
autoUpdater.logger = log;
autoUpdater.logger.transports.file.level = "info";
log.info("App starting...");

// --- Configuración General (Fácil de adaptar a otros proyectos) ---
const CONFIG = {
  url: "https://drive.google.com",
  offlinePage: path.join(__dirname, "offline.html"),
  iconPath: path.join(__dirname, "build/icon.png"),
  checkInterval: 30000, // milisegundos
  minWidth: 800,
  minHeight: 600,
  defaultWidth: 1200,
  defaultHeight: 800,
  startMaximized: true, // Si se establece en true, la ventana se iniciará maximizada
};

let mainWindow;
let appTray;
let useTray = true;
let isAppQuitting = false;
let isOnlineStatus = null;

// --- Funciones de Auto-actualización ---
autoUpdater.on("update-available", (info) => {
  log.info("Update available:", info);
  dialog.showMessageBox({
    type: "info",
    title: "Actualización Disponible",
    message: `Una nueva versión (${info.version}) está disponible. Descargando en segundo plano...`,
    buttons: ["OK"],
  });
});

autoUpdater.on("update-downloaded", (info) => {
  log.info("Update downloaded:", info);
  dialog
    .showMessageBox({
      type: "info",
      title: "Actualización Lista",
      message:
        "La nueva versión ha sido descargada. Se instalará al reiniciar la aplicación.",
      buttons: ["Reiniciar Ahora", "Más Tarde"],
    })
    .then((result) => {
      if (result.response === 0) {
        // Botón 'Reiniciar Ahora'
        autoUpdater.quitAndInstall();
      }
    });
});

autoUpdater.on("error", (err) => {
  log.error("Error in auto-updater:", err);
  dialog.showErrorBox(
    "Error de Actualización",
    "Fallo al buscar actualizaciones: " + err.message,
  );
});

autoUpdater.on("checking-for-update", () => {
  log.info("Checking for update...");
});

autoUpdater.on("update-not-available", () => {
  log.info("Update not available.");
});

// --- Verificación de Conectividad y Carga de Página ---
async function checkConnectivityAndLoadPage() {
  const { default: isOnline } = await import("is-online");
  const online = await isOnline();
  if (online !== isOnlineStatus) {
    // Solo notificar si el estado ha cambiado
    isOnlineStatus = online;
    if (online) {
      log.info(`App is online. Loading ${app.name}.`);
      if (mainWindow.webContents.getURL() !== CONFIG.url) {
        mainWindow.loadURL(CONFIG.url);
        new Notification({
          title: app.name,
          body: "¡Conexión restaurada! Cargando contenido...",
          icon: CONFIG.iconPath,
        }).show();
      }
    } else {
      log.warn("App is offline. Loading offline page.");
      if (mainWindow.webContents.getURL() !== `file://${CONFIG.offlinePage}`) {
        mainWindow.loadFile(CONFIG.offlinePage);
        new Notification({
          title: app.name,
          body: "¡Estás sin conexión! Por favor, revisa tu conexión a internet.",
          icon: CONFIG.iconPath,
        }).show();
      }
    }
  } else if (
    online &&
    mainWindow.webContents.getURL() === `file://${CONFIG.offlinePage}`
  ) {
    log.info("Online again, reloading URL.");
    mainWindow.loadURL(CONFIG.url);
  }
}

// --- Creación de la Ventana Principal ---
function createWindow() {
  mainWindow = new BrowserWindow({
    width: CONFIG.defaultWidth,
    height: CONFIG.defaultHeight,
    minWidth: CONFIG.minWidth,
    minHeight: CONFIG.minHeight,
    icon: CONFIG.iconPath,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false, // MUY IMPORTANTE para seguridad al cargar contenido externo
      contextIsolation: true, // MUY IMPORTANTE para seguridad
      enableRemoteModule: false, // Deprecated y no seguro
    },
  });

  // Maximizar si la configuración lo indica
  if (CONFIG.startMaximized) {
    mainWindow.maximize();
  }

  // Quitar la barra de herramientas (menú superior)
  mainWindow.removeMenu();

  // Cargar la página inicial basada en la conectividad
  checkConnectivityAndLoadPage();

  // Manejar el evento de cierre de la ventana
  mainWindow.on("close", (event) => {
    // Si el tray está activo, ocultamos la ventana.
    // Si el tray está desactivado, cerramos la app normalmente al pulsar 'X'.
    if (!isAppQuitting && useTray) {
      event.preventDefault();
      mainWindow.hide(); // Oculta la ventana en su lugar
    }
  });

  // Abrir enlaces externos en el navegador por defecto
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Manejar notificaciones web (las de Google Drive)
  mainWindow.webContents.on(
    "will-show-html-notification",
    (event, origin, notification) => {
      log.info(`Web Notification from ${origin}: ${notification.title}`);
      // event.preventDefault(); // Descomenta para prevenir la notificación por defecto de Electron
      // new Notification({ title: notification.title, body: notification.body, icon: APP_ICON_PATH }).show();
    },
  );

  // Menú contextual del clic derecho para la ventana de la aplicación
  mainWindow.webContents.on("context-menu", (event, params) => {
    const template = [
      { label: "Recargar", role: "reload" },
      { label: "Forzar Recarga", role: "forceReload" },
      { type: "separator" },
      { label: "Herramientas de Desarrollador", role: "toggleDevTools" },
      { type: "separator" },
      { label: "Cortar", role: "cut", enabled: params.isEditable },
      { label: "Copiar", role: "copy", enabled: params.hasSelection },
      { label: "Pegar", role: "paste", enabled: params.isEditable },
      { type: "separator" },
      {
        label: "Mostrar Icono en Bandeja",
        type: "checkbox",
        checked: useTray,
        click: () => toggleTray(),
      },
      {
        label: `Acerca de ${app.name}`,
        click: () => {
          dialog.showMessageBox(mainWindow, {
            title: `Acerca de ${app.name}`,
            message: `Versión: ${app.getVersion()}\nElectron: ${process.versions.electron}\nNode: ${process.versions.node}\nChromium: ${process.versions.chrome}`,
            detail: `Aplicación de escritorio basada en ${CONFIG.url}`,
            buttons: ["OK"],
          });
        },
      },
    ];
    const menu = Menu.buildFromTemplate(template);
    menu.popup(mainWindow);
  });
}

// --- Configuración del Icono en la Bandeja del Sistema (Tray) ---
function createTray() {
  if (appTray) return; // Evitar duplicados

  appTray = new Tray(CONFIG.iconPath);
  appTray.setToolTip(app.name);

  const contextMenu = Menu.buildFromTemplate([
    { label: "Mostrar Aplicación", click: () => mainWindow.show() },
    { label: "Ocultar Aplicación", click: () => mainWindow.hide() },
    { type: "separator" },
    {
      label: "Icono de Bandeja Activo",
      type: "checkbox",
      checked: true,
      click: () => toggleTray(),
    },
    {
      label: "Verificar Actualizaciones",
      click: () => autoUpdater.checkForUpdatesAndNotify(),
    },
    { type: "separator" },
    {
      label: "Salir",
      click: () => {
        isAppQuitting = true; // Establece la bandera para permitir el cierre
        app.quit();
      },
    },
  ]);

  appTray.setContextMenu(contextMenu);

  // Al hacer clic en el icono de la bandeja, mostrar/ocultar la ventana
  appTray.on("click", () => {
    mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
  });
}

// --- Lógica para Alternar el Tray ---
function toggleTray() {
  if (useTray) {
    // Desactivar Tray
    if (appTray) {
      appTray.destroy();
      appTray = null;
    }
    useTray = false;
    log.info("Tray icon disabled by user.");
  } else {
    // Activar Tray
    useTray = true;
    createTray();
    log.info("Tray icon enabled by user.");
  }
}

// --- Eventos del Ciclo de Vida de la Aplicación ---
app.whenReady().then(() => {
  createWindow();
  if (useTray) createTray();

  autoUpdater.checkForUpdatesAndNotify();

  // Verificar conectividad periódicamente (cada 30 segundos)
  setInterval(checkConnectivityAndLoadPage, CONFIG.checkInterval);

  app.on("activate", () => {
    // En macOS, es común recrear una ventana cuando el dock icon es clicado y no hay otras ventanas abiertas.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow.show();
    }
  });
});

app.on("window-all-closed", () => {
  // En macOS, las aplicaciones suelen permanecer activas en la barra de menú incluso si todas las ventanas están cerradas.
  // Como tenemos un icono en la bandeja, no cerramos la aplicación completamente.
  // Si no tuviéramos la bandeja, aquí iría `app.quit()` para cerrar la app en todas las plataformas.
  if (process.platform !== "darwin") {
    // Si no es macOS, y no queremos que la app se cierre al cerrar todas las ventanas,
    // no hacemos nada aquí. La app seguirá corriendo en la bandeja.
  }
});

// Manejar el evento antes de que la aplicación se cierre completamente
app.on("before-quit", () => {
  isAppQuitting = true; // Asegurarse de que la bandera esté en true al salir
});
