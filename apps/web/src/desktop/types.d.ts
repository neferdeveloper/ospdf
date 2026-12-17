import type { StoredFile } from "../lib/api";
declare global {
  interface Window {
    ospdf?: {
      platform: string;
      chooseFiles: () => Promise<StoredFile[]>;
      saveFile: (id: string) => Promise<boolean>;
      openDataFolder: () => Promise<string>;
      onOpen: (callback: () => void) => () => void;
    };
  }
}
export {};
