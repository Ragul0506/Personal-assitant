"use client";

import { createClient } from "@/lib/supabase/client";
import type {
  DocumentStatus,
  ImageAsset,
  Project,
  SegregatedItem,
  SegregatedItemType,
  Todo,
  TodoPriority,
} from "@/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

async function getAccessToken() {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Not authenticated");
  }

  return session.access_token;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed with ${response.status}`;
    try {
      const body = await response.json();
      message = body.detail ?? message;
    } catch {
      // Keep the generic message when the backend returns no JSON body.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function getProject(projectId: string) {
  return apiFetch<Project>(`/api/v1/projects/${projectId}`);
}

export async function getSegregatedItems(params: {
  projectId: string;
  type?: SegregatedItemType;
  tagId?: string;
}) {
  const searchParams = new URLSearchParams({ project_id: params.projectId });
  if (params.type) {
    searchParams.set("type", params.type);
  }
  if (params.tagId) {
    searchParams.set("tag_id", params.tagId);
  }

  return apiFetch<SegregatedItem[]>(`/api/v1/items?${searchParams.toString()}`);
}

export async function getImages(projectId: string) {
  const searchParams = new URLSearchParams({ project_id: projectId });
  return apiFetch<ImageAsset[]>(`/api/v1/images?${searchParams.toString()}`);
}

export async function uploadPDF(projectId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("project_id", projectId);

  return apiFetch<{ document_id: string; status: "processing" }>(
    "/api/v1/documents/upload",
    {
      method: "POST",
      body: formData,
    },
  );
}

export async function getDocumentStatus(documentId: string) {
  return apiFetch<DocumentStatus>(`/api/v1/documents/${documentId}`);
}

export async function updateSegregatedItem(itemId: string, content: string) {
  return apiFetch<SegregatedItem>(`/api/v1/items/${itemId}`, {
    method: "PUT",
    body: JSON.stringify({ content }),
  });
}

export async function deleteSegregatedItem(itemId: string) {
  return apiFetch<void>(`/api/v1/items/${itemId}`, {
    method: "DELETE",
  });
}

// ── Projects list ──────────────────────────────────────────────────────────────

export async function getProjects() {
  return apiFetch<Project[]>("/api/v1/projects/");
}

// ── Todos ──────────────────────────────────────────────────────────────────────

export interface TodoFilters {
  project_id?: string;
  completed?: boolean;
  priority?: TodoPriority;
}

export interface CreateTodoInput {
  title: string;
  description?: string;
  due_date?: string;
  priority: TodoPriority;
  project_id?: string;
}

export interface UpdateTodoInput {
  title?: string;
  description?: string;
  due_date?: string | null;
  priority?: TodoPriority;
  completed?: boolean;
  project_id?: string | null;
}

export async function getTodos(filters?: TodoFilters) {
  const params = new URLSearchParams();
  if (filters?.project_id) params.set("project_id", filters.project_id);
  if (filters?.completed !== undefined) params.set("completed", String(filters.completed));
  if (filters?.priority) params.set("priority", filters.priority);
  const qs = params.toString();
  return apiFetch<Todo[]>(`/api/v1/todos${qs ? `?${qs}` : ""}`);
}

export async function createTodo(input: CreateTodoInput) {
  return apiFetch<Todo>("/api/v1/todos", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateTodo(id: string, input: UpdateTodoInput) {
  return apiFetch<Todo>(`/api/v1/todos/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteTodo(id: string) {
  return apiFetch<void>(`/api/v1/todos/${id}`, {
    method: "DELETE",
  });
}

export async function toggleTodo(id: string) {
  return apiFetch<Todo>(`/api/v1/todos/${id}/toggle`, {
    method: "PATCH",
  });
}

// ── Chat / RAG ─────────────────────────────────────────────────────────────────

export async function chatWithAI(
  question: string,
  projectId?: string,
): Promise<{ answer: string }> {
  return apiFetch<{ answer: string }>("/api/v1/chat", {
    method: "POST",
    body: JSON.stringify({
      question,
      ...(projectId ? { project_id: projectId } : {}),
    }),
  });
}

// ── Settings ───────────────────────────────────────────────────────────────────

export async function getUserSettings() {
  return apiFetch<import("@/types").UserSettings>("/api/v1/settings/");
}

export async function updateUserSettings(
  settings: import("@/types").UserSettings,
) {
  return apiFetch<import("@/types").UserSettings>("/api/v1/settings/", {
    method: "PUT",
    body: JSON.stringify(settings),
  });
}

// ── Projects (create / delete helpers) ────────────────────────────────────────

export async function createProject(name: string) {
  return apiFetch<import("@/types").Project>("/api/v1/projects/", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function deleteProject(id: string) {
  return apiFetch<void>(`/api/v1/projects/${id}`, { method: "DELETE" });
}
