import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  RCA_SCHEMA_VERSION,
  type IncidentRecord,
  type RcaReport,
  type RcaStoreV1,
} from '../types/rca';
import { createInitialRcaStore } from '../data/rcaSeedData';
import { loadRcaStore, saveRcaStore, validateIncidentRecord } from '../utils/rca';

interface ActionResult {
  ok: boolean;
  message?: string;
}

interface RcaContextValue {
  store: RcaStoreV1;
  storageWarning: string | null;
  dismissStorageWarning: () => void;
  addIncident: (record: IncidentRecord) => ActionResult;
  updateIncident: (id: string, patch: Partial<IncidentRecord>) => ActionResult;
  deleteIncident: (id: string) => void;
  saveReport: (report: RcaReport) => void;
  getReportForIncident: (incidentId: string) => RcaReport | undefined;
  resetRcaDemoData: () => void;
}

const RcaContext = createContext<RcaContextValue | null>(null);

export function RcaProvider({ children }: { children: React.ReactNode }) {
  const [initResult] = useState(() => loadRcaStore(createInitialRcaStore()));
  const [store, setStore] = useState<RcaStoreV1>(initResult.store);
  const [storageWarning, setStorageWarning] = useState<string | null>(initResult.warning || null);

  useEffect(() => {
    const res = saveRcaStore(store);
    if (!res.ok && res.error) {
      setStorageWarning(res.error);
    }
  }, [store]);

  const dismissStorageWarning = useCallback(() => setStorageWarning(null), []);

  const addIncident = useCallback(
    (record: IncidentRecord): ActionResult => {
      const normalizedId = record.id.trim().toUpperCase();
      if (store.incidents.some((inc) => inc.id.trim().toUpperCase() === normalizedId)) {
        return { ok: false, message: `Incident ID "${record.id.trim()}" already exists.` };
      }
      const validated = validateIncidentRecord({ ...record, id: normalizedId });
      if (!validated.ok) return { ok: false, message: validated.error };

      setStore((prev) => ({
        ...prev,
        schemaVersion: RCA_SCHEMA_VERSION,
        incidents: [validated.incident, ...prev.incidents],
      }));
      return { ok: true };
    },
    [store.incidents]
  );

  const updateIncident = useCallback(
    (id: string, patch: Partial<IncidentRecord>): ActionResult => {
      const target = store.incidents.find((inc) => inc.id === id);
      if (!target) return { ok: false, message: `Incident "${id}" not found.` };
      const merged = { ...target, ...patch, id: target.id };
      const validated = validateIncidentRecord(merged);
      if (!validated.ok) return { ok: false, message: validated.error };

      setStore((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) => (inc.id === id ? validated.incident : inc)),
      }));
      return { ok: true };
    },
    [store.incidents]
  );

  const deleteIncident = useCallback((id: string) => {
    setStore((prev) => {
      const nextReports = { ...prev.reports };
      delete nextReports[id];
      return {
        ...prev,
        incidents: prev.incidents.filter((inc) => inc.id !== id),
        reports: nextReports,
      };
    });
  }, []);

  const saveReport = useCallback((report: RcaReport) => {
    setStore((prev) => ({
      ...prev,
      reports: {
        ...prev.reports,
        [report.incidentId]: {
          ...report,
          schemaVersion: RCA_SCHEMA_VERSION,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
  }, []);

  const getReportForIncident = useCallback(
    (incidentId: string) => store.reports[incidentId],
    [store.reports]
  );

  const resetRcaDemoData = useCallback(() => {
    const fresh = createInitialRcaStore();
    setStore(fresh);
    setStorageWarning(null);
  }, []);

  return (
    <RcaContext.Provider
      value={{
        store,
        storageWarning,
        dismissStorageWarning,
        addIncident,
        updateIncident,
        deleteIncident,
        saveReport,
        getReportForIncident,
        resetRcaDemoData,
      }}
    >
      {children}
    </RcaContext.Provider>
  );
}

export function useRca(): RcaContextValue {
  const ctx = useContext(RcaContext);
  if (!ctx) throw new Error('useRca must be used within RcaProvider');
  return ctx;
}
