"use client";

import { AlertCircle, FileImage, FileText, Network, NotebookText } from "lucide-react";
import type { ComponentType } from "react";
import { useMemo, useState } from "react";

import { SegregatedItemCard } from "@/components/project/SegregatedItemCard";
import { UploadDialog } from "@/components/project/UploadDialog";
import { Button } from "@/components/ui/button";
import {
  useDeleteSegregatedItem,
  useProjectImages,
  useSegregatedItems,
  useUpdateSegregatedItem,
} from "@/hooks/useSegregatedItems";
import { useProject } from "@/hooks/useProject";
import { cn } from "@/lib/utils";
import type { ImageAsset, SegregatedItem, SegregatedItemType } from "@/types";

type ProjectTab = "notes" | "documents" | "diagrams" | "images";

const tabs: Array<{
  id: ProjectTab;
  label: string;
  type?: SegregatedItemType;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "notes", label: "Notes", type: "note", icon: NotebookText },
  { id: "documents", label: "Documents", type: "document", icon: FileText },
  { id: "diagrams", label: "Diagrams", type: "diagram", icon: Network },
  { id: "images", label: "Images", icon: FileImage },
];

export default function ProjectPage({ params }: { params: { id: string } }) {
  const projectId = params.id;
  const [activeTab, setActiveTab] = useState<ProjectTab>("notes");
  const [uploadOpen, setUploadOpen] = useState(false);

  const activeType = useMemo(
    () => tabs.find((tab) => tab.id === activeTab)?.type,
    [activeTab],
  );

  const project = useProject(projectId);
  const items = useSegregatedItems(projectId, activeType);
  const images = useProjectImages(projectId);
  const updateItem = useUpdateSegregatedItem(projectId, activeType);
  const deleteItem = useDeleteSegregatedItem(projectId, activeType);

  const visibleItems = items.data ?? [];
  const visibleImages = images.data ?? [];
  const showItems = activeTab !== "images";

  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-card p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <div className="mb-3 inline-flex rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground">
              Project workspace
            </div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {project.isLoading ? "Loading project..." : project.data?.name ?? "Project"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Review extracted knowledge, upload PDFs, and keep project material organized by type.
            </p>
          </div>
          <UploadDialog projectId={projectId} open={uploadOpen} onOpenChange={setUploadOpen} />
        </div>

        {project.error && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {project.error.message}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2 rounded-lg border bg-card p-2 shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.id === activeTab;
          return (
            <Button
              key={tab.id}
              type="button"
              variant={active ? "default" : "ghost"}
              className={cn("justify-start", active && "shadow-sm")}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {showItems ? (
        <section className="space-y-4">
          {items.isLoading ? (
            <LoadingGrid />
          ) : items.error ? (
            <ErrorState message={items.error.message} />
          ) : visibleItems.length === 0 ? (
            <EmptyState title={`No ${activeTab} yet`} description="Upload a PDF to populate this view." />
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleItems.map((item: SegregatedItem) => (
                <SegregatedItemCard
                  key={item.id}
                  item={item}
                  saving={updateItem.isPending}
                  deleting={deleteItem.isPending}
                  onSave={(content) => updateItem.mutate({ itemId: item.id, content })}
                  onDelete={() => deleteItem.mutate(item.id)}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section>
          {images.isLoading ? (
            <LoadingGrid />
          ) : images.error ? (
            <ErrorState message={images.error.message} />
          ) : visibleImages.length === 0 ? (
            <EmptyState title="No images yet" description="Uploaded project images will appear here." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleImages.map((image: ImageAsset) => (
                <article key={image.id} className="rounded-lg border bg-card p-4 shadow-sm">
                  <div className="mb-3 flex items-center gap-2">
                    <FileImage className="h-4 w-4 text-primary" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{image.filename}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(image.uploaded_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="truncate rounded-md border bg-background px-3 py-2 text-xs text-muted-foreground">
                    {image.storage_path}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function LoadingGrid() {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-56 animate-pulse rounded-lg border bg-muted" />
      ))}
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
      <AlertCircle className="h-4 w-4" />
      {message}
    </div>
  );
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-card p-10 text-center shadow-sm">
      <div className="text-base font-medium">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{description}</div>
    </div>
  );
}
