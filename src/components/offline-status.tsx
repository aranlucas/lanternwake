import { useEffect, useState } from "react";

export function OfflineStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);

  const [cacheReady, setCacheReady] = useState(false);

  useEffect(() => {
    const network = () => setOffline(!navigator.onLine);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);

    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      void navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => setCacheReady(true))
        .catch(() => setCacheReady(false));
    }

    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, []);

  return (
    <div className="quiet-footer">
      <span>
        {offline
          ? cacheReady
            ? "Offline · the garden is with you"
            : "Offline"
          : cacheReady
            ? "Ready for offline play"
            : "A little company, whenever you need it."}
      </span>
      <span className="key-help">Move: arrows or WASD · Rewind: R · Wait: Space</span>
    </div>
  );
}
