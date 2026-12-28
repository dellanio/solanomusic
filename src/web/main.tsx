import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { configured, observe, type Account } from "./cloud/session";
import "./app.css";
import "./cloud/cloud.css";

function Root() {
  const [account, setAccount] = useState<Account | null | undefined>(configured ? undefined : null);
  const [interrupted, setInterrupted] = useState(false);
  useEffect(
    () =>
      observe((next, expired) => {
        setAccount(next);
        setInterrupted(expired);
      }),
    [],
  );
  useEffect(() => {
    const hide = (e: PageTransitionEvent) => {
      if (e.persisted && account) document.getElementById("root")!.hidden = true;
    };
    window.addEventListener("pagehide", hide);
    const check = (e: PageTransitionEvent) => {
      if (e.persisted && account) location.reload();
    };
    window.addEventListener("pageshow", check);
    return () => {
      window.removeEventListener("pageshow", check);
      window.removeEventListener("pagehide", hide);
    };
  }, [account]);
  if (account === undefined)
    return <p style={{ textAlign: "center", marginTop: "40vh" }}>Abrindo a biblioteca…</p>;
  return (
    <App key={account ? "account:" + account.id : "guest"} account={account} interrupted={interrupted} />
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
