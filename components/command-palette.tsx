"use client";

import {
  FolderKanban,
  Gauge,
  ListTodo,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { getProjects, getTodos } from "@/lib/api";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
    staleTime: 60_000,
    enabled: open,
  });

  const { data: todos = [] } = useQuery({
    queryKey: ["todos", undefined],
    queryFn: () => getTodos({ completed: false }),
    staleTime: 30_000,
    enabled: open,
  });

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9 justify-start gap-2 text-muted-foreground">
          <Search className="h-4 w-4" />
          <span className="hidden sm:inline">Search or run command</span>
          <kbd className="ml-4 hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[11px] sm:inline">
            ⌘K
          </kbd>
        </Button>
      </DialogTrigger>

      <DialogContent className="overflow-hidden p-0" aria-label="Command palette">
        <Command>
          <CommandInput placeholder="Search projects, todos, navigate…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            {/* ── Navigation ───────────────────────────────────────── */}
            <CommandGroup heading="Navigate">
              <CommandItem onSelect={() => go("/dashboard")}>
                <Gauge className="h-4 w-4" />
                Dashboard
              </CommandItem>
              <CommandItem onSelect={() => go("/projects")}>
                <FolderKanban className="h-4 w-4" />
                All Projects
              </CommandItem>
              <CommandItem onSelect={() => go("/todos")}>
                <ListTodo className="h-4 w-4" />
                Tasks
              </CommandItem>
              <CommandItem onSelect={() => go("/settings")}>
                <Settings className="h-4 w-4" />
                Settings
              </CommandItem>
            </CommandGroup>

            <CommandSeparator />

            {/* ── Projects ──────────────────────────────────────────── */}
            {projects.length > 0 && (
              <CommandGroup heading="Projects">
                {projects.slice(0, 8).map((p) => (
                  <CommandItem key={p.id} onSelect={() => go(`/projects/${p.id}`)}>
                    <FolderKanban className="h-4 w-4 text-primary" />
                    {p.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {/* ── Open Tasks ────────────────────────────────────────── */}
            {todos.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Open tasks">
                  {todos.slice(0, 5).map((t) => (
                    <CommandItem key={t.id} onSelect={() => go("/todos")}>
                      <ListTodo className="h-4 w-4" />
                      {t.title}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            <CommandSeparator />

            {/* ── Quick actions ─────────────────────────────────────── */}
            <CommandGroup heading="Quick actions">
              <CommandItem
                onSelect={() => {
                  setOpen(false);
                  toast.info("Use the New Project button on the Projects page.");
                  router.push("/projects");
                }}
              >
                <Plus className="h-4 w-4" />
                New Project
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setOpen(false);
                  router.push("/todos");
                  toast.info('Click "Add Task" to create a new task.');
                }}
              >
                <Plus className="h-4 w-4" />
                New Task
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
