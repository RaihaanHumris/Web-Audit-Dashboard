"use client";

import { useEffect, useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import OverviewDashboard from "@/components/OverviewDashboard";
import ProjectsManager from "@/components/ProjectsManager";
import DebuggerWorkspace from "@/components/DebuggerWorkspace";
import SeoAnalyzer from "@/components/SeoAnalyzer";
import SpeedInspector from "@/components/SpeedInspector";
import SslMonitor from "@/components/SslMonitor";
import SecurityReport from "@/components/SecurityReport";
import DeployLog from "@/components/DeployLog";
import SettingsAutomation from "@/components/SettingsAutomation";
import { checkedLabel, DEFAULT_SETTINGS, type AppSettings, type Project, type View } from "@/lib/types";

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState<string[]>([]);
  const [scanningAll, setScanningAll] = useState(false);
  const [debugTarget, setDebugTarget] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    fetch("/api/projects")
      .then((res) => res.json())
      .then((data: Project[]) => setProjects(data))
      .catch(() => setError("Gagal memuat daftar proyek"))
      .finally(() => setLoading(false));
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data: AppSettings) => setSettings(data))
      .catch(() => {});
  }, []);

  async function addProject(name: string, url: string) {
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal menambah proyek");
      setProjects((prev) => [...prev, data as Project]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah proyek");
      return false;
    }
  }

  async function scanOne(project: Project) {
    setScanning((prev) => [...prev, project.id]);
    setError(null);
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: project.id, url: project.url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal memindai");
      setProjects((prev) => prev.map((p) => (p.id === data.id ? (data as Project) : p)));
      if (settings.webhookUrl && (data as Project).responseTime > settings.responseThresholdMs) {
        void fetch("/api/webhook-test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            url: settings.webhookUrl,
            message: `⚠️ ${project.name} lambat: ${(data as Project).responseTime} ms (ambang ${settings.responseThresholdMs} ms)`,
          }),
        }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memindai");
    } finally {
      setScanning((prev) => prev.filter((id) => id !== project.id));
    }
  }

  async function scanAll() {
    if (scanningAll || projects.length === 0) return;
    setScanningAll(true);
    try {
      await Promise.all(projects.map(scanOne));
    } finally {
      setScanningAll(false);
    }
  }

  async function removeProject(project: Project) {
    setProjects((prev) => prev.filter((p) => p.id !== project.id));
    const res = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("Gagal menghapus proyek, daftar dimuat ulang");
      setProjects(await (await fetch("/api/projects")).json());
    }
  }

  function openDebugger(project: Project) {
    setDebugTarget(project.id);
    setView("debugger");
  }

  // Auto-scan mengikuti interval di Pengaturan & Otomasi selama tab terbuka.
  const scanAllRef = useRef(scanAll);
  useEffect(() => {
    scanAllRef.current = scanAll;
  });
  useEffect(() => {
    if (!settings.intervalMinutes) return;
    const timer = setInterval(() => void scanAllRef.current(), settings.intervalMinutes * 60_000);
    return () => clearInterval(timer);
  }, [settings.intervalMinutes]);

  const lastAudit =
    projects.reduce<string | null>((latest, project) => {
      if (!project.lastChecked) return latest;
      return !latest || project.lastChecked > latest ? project.lastChecked : latest;
    }, null) ?? null;
  const issueCount = projects.reduce((sum, project) => sum + project.issues.length, 0);

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar
        view={view}
        onChange={setView}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        projectCount={projects.length}
        issueCount={issueCount}
        lastAudit={lastAudit ? checkedLabel(lastAudit) : null}
        onScanAll={scanAll}
        scanningAll={scanningAll}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar view={view} onMenu={() => setSidebarOpen(true)} />

        <main className="w-full flex-1 px-4 py-6 sm:px-8">
          {view === "overview" && (
            <OverviewDashboard
              projects={projects}
              onManage={() => setView("projects")}
              onDebug={openDebugger}
              responseThreshold={settings.responseThresholdMs}
            />
          )}
          {view === "projects" && (
            <ProjectsManager
              projects={projects}
              loading={loading}
              error={error}
              scanning={scanning}
              scanningAll={scanningAll}
              onAdd={addProject}
              onScan={scanOne}
              onScanAll={scanAll}
              onRemove={removeProject}
              onDebug={openDebugger}
            />
          )}
          {view === "ssl" && <SslMonitor projects={projects} />}
          {view === "debugger" && (
            <DebuggerWorkspace
              key={debugTarget ?? "default"}
              projects={projects}
              initialProjectId={debugTarget}
            />
          )}
          {view === "seo" && <SeoAnalyzer projects={projects} />}
          {view === "speed" && <SpeedInspector projects={projects} />}
          {view === "reports" && <SecurityReport projects={projects} />}
          {view === "logs" && <DeployLog projects={projects} />}
          {view === "settings" && <SettingsAutomation settings={settings} onSaved={setSettings} />}
        </main>
      </div>
    </div>
  );
}
