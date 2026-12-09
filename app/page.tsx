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
import CliDocs from "@/components/CliDocs";
import { readJson } from "@/lib/http";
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
  const [debugTechOpen, setDebugTechOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    fetch("/api/projects")
      .then((res) => readJson<Project[]>(res))
      .then((data) => setProjects(data))
      .catch(() => setError("Gagal memuat daftar proyek"))
      .finally(() => setLoading(false));
    fetch("/api/settings")
      .then((res) => readJson<AppSettings>(res))
      .then((data) => setSettings(data))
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
      const project = await readJson<Project>(res);
      setProjects((prev) => [...prev, project]);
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
      const data = await readJson<Project>(res);
      setProjects((prev) => prev.map((p) => (p.id === data.id ? data : p)));
      if (settings.webhookUrl && data.responseTime > settings.responseThresholdMs) {
        void fetch("/api/webhook-test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            url: settings.webhookUrl,
            message: `⚠️ ${project.name} lambat: ${data.responseTime} ms (ambang ${settings.responseThresholdMs} ms)`,
          }),
        }).catch(() => {});
      }
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memindai");
      return false;
    } finally {
      setScanning((prev) => prev.filter((id) => id !== project.id));
    }
  }

  async function refreshProjects(): Promise<Project[]> {
    const res = await fetch("/api/projects");
    const data = await readJson<Project[]>(res);
    setProjects(data);
    return data;
  }

  async function scanAll(targetList?: Project[]) {
    const list = targetList ?? projects;
    if (scanningAll || list.length === 0) return false;
    setScanningAll(true);
    try {
      const results = await Promise.all(list.map(scanOne));
      return results.every(Boolean);
    } finally {
      setScanningAll(false);
    }
  }

  async function removeProject(project: Project) {
    setProjects((prev) => prev.filter((p) => p.id !== project.id));
    try {
      const res = await fetch(`/api/projects?id=${encodeURIComponent(project.id)}`, { method: "DELETE" });
      await readJson<{ ok: boolean }>(res);
      return true;
    } catch {
      setError("Gagal menghapus proyek, daftar dimuat ulang");
      setProjects(await readJson<Project[]>(await fetch("/api/projects")));
      return false;
    }
  }

  function openDebugger(project: Project) {
    setDebugTarget(project.id);
    setDebugTechOpen(false);
    setView("debugger");
  }

  function openTechStack(project: Project) {
    setDebugTarget(project.id);
    setDebugTechOpen(true);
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
    <div className="flex min-h-screen items-start bg-zinc-950 text-zinc-100">
      <Sidebar
        view={view}
        onChange={setView}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        projectCount={projects.length}
        issueCount={issueCount}
        lastAudit={lastAudit ? checkedLabel(lastAudit) : null}
        onRefresh={refreshProjects}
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
              onScanAll={() => scanAll()}
              onRefresh={refreshProjects}
              onRemove={removeProject}
              onDebug={openDebugger}
              onTech={openTechStack}
            />
          )}
          {view === "ssl" && <SslMonitor projects={projects} />}
          {view === "debugger" && (
            <DebuggerWorkspace
              key={`${debugTarget ?? "default"}-${debugTechOpen ? "tech" : "bugs"}`}
              projects={projects}
              initialProjectId={debugTarget}
              initialTab={debugTechOpen ? "tech" : "bugs"}
            />
          )}
          {view === "seo" && <SeoAnalyzer projects={projects} />}
          {view === "speed" && <SpeedInspector projects={projects} />}
          {view === "reports" && <SecurityReport projects={projects} />}
          {view === "logs" && <DeployLog projects={projects} />}
          {view === "settings" && <SettingsAutomation settings={settings} onSaved={setSettings} onSynced={refreshProjects} />}
          {view === "cli-docs" && <CliDocs />}
        </main>
      </div>
    </div>
  );
}
