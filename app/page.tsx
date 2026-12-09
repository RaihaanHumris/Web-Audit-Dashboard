"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import OverviewDashboard from "@/components/OverviewDashboard";
import ProjectsManager from "@/components/ProjectsManager";
import DebuggerWorkspace from "@/components/DebuggerWorkspace";
import SeoAnalyzer from "@/components/SeoAnalyzer";
import SecurityReport from "@/components/SecurityReport";
import type { Project, View } from "@/lib/types";

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState<string[]>([]);
  const [scanningAll, setScanningAll] = useState(false);
  const [debugTarget, setDebugTarget] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/projects")
      .then((res) => res.json())
      .then((data: Project[]) => setProjects(data))
      .catch(() => setError("Gagal memuat daftar proyek"))
      .finally(() => setLoading(false));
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

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      <Sidebar
        view={view}
        onChange={setView}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        projectCount={projects.length}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar view={view} onMenu={() => setSidebarOpen(true)} />

        <main className="w-full flex-1 px-4 py-6 sm:px-8">
          {view === "overview" && (
            <OverviewDashboard
              projects={projects}
              onManage={() => setView("projects")}
              onDebug={openDebugger}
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
          {view === "debugger" && (
            <DebuggerWorkspace
              key={debugTarget ?? "default"}
              projects={projects}
              initialProjectId={debugTarget}
            />
          )}
          {view === "seo" && <SeoAnalyzer projects={projects} />}
          {view === "reports" && <SecurityReport projects={projects} />}
        </main>
      </div>
    </div>
  );
}
