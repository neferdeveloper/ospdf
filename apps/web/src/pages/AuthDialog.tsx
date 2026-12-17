import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import styles from "./auth.module.css";

export function AuthDialog({ onClose }: { onClose: () => void }) {
  const { signIn } = useSession();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(null);
    try {
      const account =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({ name: String(form.get("name") ?? ""), email, password });
      signIn(account);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <form className={styles.dialog} onClick={(event) => event.stopPropagation()} onSubmit={onSubmit}>
        <h2>{mode === "login" ? "Welcome back." : "Create your account."}</h2>
        <p>{mode === "login" ? "Sign in to see your files." : "It takes a few seconds."}</p>
        {mode === "register" && (
          <label className={styles.field}>
            Name
            <input name="name" autoComplete="name" required />
          </label>
        )}
        <label className={styles.field}>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label className={styles.field}>
          Password
          <input name="password" type="password" autoComplete="current-password" required minLength={8} />
        </label>
        {error && <p className={styles.error}>{error}</p>}
        <Button type="submit" disabled={pending}>
          {pending ? "Just a moment..." : mode === "login" ? "Sign in" : "Create account"}
        </Button>
        <p className={styles.switch}>
          {mode === "login" ? "New to PDFly? " : "Already have an account? "}
          <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}
