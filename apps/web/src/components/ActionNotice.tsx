import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";

export default function ActionNotice() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "string") return;
      setMessage(detail);
      clearTimeout(timeout);
      timeout = setTimeout(() => setMessage(""), 5000);
    };
    window.addEventListener("fleet-notice", show);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("fleet-notice", show);
    };
  }, []);

  if (!message) return null;
  return <div className="action-notice" role="status"><Check size={15} />{message}<button aria-label="Dismiss notification" onClick={() => setMessage("")}><X size={14} /></button></div>;
}
