import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, type Account, type FileList } from "./api";

interface SessionValue {
  user: Account | null;
  files: FileList | null;
  loading: boolean;
  refreshFiles: () => Promise<void>;
  signIn: (user: Account) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>(null);
  const [files, setFiles] = useState<FileList | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshFiles = useCallback(async () => {
    setFiles(await api.files());
  }, []);

  useEffect(() => {
    void refreshFiles().finally(() => setLoading(false));
  }, [refreshFiles]);

  const signIn = (account: Account) => {
    setUser(account);
    void refreshFiles();
  };

  const signOut = async () => {
    await api.logout();
    setUser(null);
    setFiles(null);
  };

  return (
    <SessionContext.Provider value={{ user, files, loading, refreshFiles, signIn, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
