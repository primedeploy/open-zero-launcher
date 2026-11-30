import { useEffect, useState } from "react";
import {
  applyAvailableOtaUpdate,
  openPlayStoreListing,
  resolvePlayUpdatePrompt,
} from "../services";

let startup: Promise<boolean> | null = null;

function readStartup(): Promise<boolean> {
  if (!startup) {
    startup = (async () => {
      const restarted = await applyAvailableOtaUpdate();
      if (restarted) return false;
      return resolvePlayUpdatePrompt();
    })().catch(() => false);
  }
  return startup;
}

export function useStartupUpdates() {
  const [playUpdateVisible, setPlayUpdateVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;
    readStartup().then((show) => {
      if (!cancelled && show) setPlayUpdateVisible(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function updateFromPlay() {
    setPlayUpdateVisible(false);
    try {
      await openPlayStoreListing();
    } catch {}
  }

  function dismissPlayUpdate() {
    setPlayUpdateVisible(false);
  }

  return { playUpdateVisible, updateFromPlay, dismissPlayUpdate };
}
