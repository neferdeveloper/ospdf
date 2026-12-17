const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ospdf", {
  platform: "windows",
  chooseFiles: () => ipcRenderer.invoke("ospdf:choose"),
  saveFile: (id) => ipcRenderer.invoke("ospdf:save", id),
  openDataFolder: () => ipcRenderer.invoke("ospdf:data-folder"),
  onOpen: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("ospdf:open", listener);
    return () => ipcRenderer.removeListener("ospdf:open", listener);
  },
});
