"use client";

import {
  ChevronDown,
  FolderKanban,
  Gauge,
  ListTodo,
  LogOut,
  Settings,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/app/providers";
import { createClient } from "@/lib/supabase/client";
import type { Project, Tag as TagType } from "@/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export function Sidebar() {
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tags, setTags] = useState<TagType[]>([]);
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;

      const headers = { Authorization: `Bearer ${session.access_token}` };
      const [pRes, tRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/v1/projects/`, { headers }),
        fetch(`${API_BASE_URL}/api/v1/tags`, { headers }),
      ]);
      if (pRes.ok) setProjects(await pRes.json());
      if (tRes.ok) setTags(await tRes.json());
    };
    load();
  }, []);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/auth/login");
  }

  return (
    <aside className="hidden min-h-screen w-72 flex-col border-r bg-card/80 px-4 py-5 backdrop-blur lg:flex">
      {/* Brand */}
      <div className="mb-8 px-2">
        <div className="text-lg font-semibold tracking-tight">DevVault</div>
        <div className="text-xs text-muted-foreground">
          {user?.email ?? "Knowledge & tasks"}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1">
        <Button asChild variant="ghost" className="w-full justify-start">
          <Link href="/dashboard">
            <Gauge className="h-4 w-4" />
            Dashboard
          </Link>
        </Button>

        {/* Projects collapsible */}
        <Button
          type="button"
          variant="ghost"
          className="w-full justify-between"
          onClick={() => setProjectsOpen((v) => !v)}
        >
          <span className="inline-flex items-center gap-2">
            <FolderKanban className="h-4 w-4" />
            Projects
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${projectsOpen ? "rotate-180" : ""}`}
          />
        </Button>

        {projectsOpen && (
          <div className="ml-6 space-y-1 py-1">
            <Link
              href="/projects"
              className="block rounded-md px-3 py-2 text-xs font-medium text-primary hover:bg-muted"
            >
              All projects →
            </Link>
            {projects.length === 0 ? (
              <div className="px-3 py-1 text-xs text-muted-foreground">
                No projects yet
              </div>
            ) : (
              projects.slice(0, 10).map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="block truncate rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {p.name}
                </Link>
              ))
            )}
          </div>
        )}

        <Button asChild variant="ghost" className="w-full justify-start">
          <Link href="/todos">
            <ListTodo className="h-4 w-4" />
            Tasks
          </Link>
        </Button>

        <Button asChild variant="ghost" className="w-full justify-start">
          <Link href="/settings">
            <Settings className="h-4 w-4" />
            Settings
          </Link>
        </Button>
      </nav>

      {/* Tags */}
      <div className="mt-6 border-t pt-5">
        <div className="mb-3 flex items-center gap-2 px-2 text-xs font-medium uppercase text-muted-foreground">
          <Tag className="h-3.5 w-3.5" />
          Tags
        </div>
        <div className="space-y-1">
          {tags.length === 0 ? (
            <div className="px-2 text-xs text-muted-foreground">No tags yet</div>
          ) : (
            tags.slice(0, 8).map((tag) => (
              <Link
                key={tag.id}
                href={`/dashboard?tag=${tag.id}`}
                className="block truncate rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                #{tag.name}
              </Link>
            ))
          )}
        </div>
      </div>

      {/* Sign out */}
      <div className="mt-4 border-t pt-4">
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground"
          onClick={handleSignOut}
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>
    </aside>
  );
}
