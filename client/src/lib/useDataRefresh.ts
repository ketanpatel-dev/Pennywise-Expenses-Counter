import { useEffect } from "react";
import { DATA_CHANGED_EVENT, DATA_CHANGED_STORAGE_KEY } from "./api";

export function useDataRefresh(refresh: () => void | Promise<void>) {
  useEffect(() => {
    const handleChange = () => { void refresh(); };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === DATA_CHANGED_STORAGE_KEY) handleChange();
    };
    window.addEventListener(DATA_CHANGED_EVENT, handleChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, handleChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [refresh]);
}
