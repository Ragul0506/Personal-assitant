export type ThemeName = "light" | "dark" | "solarized" | "high-contrast";
export type ClockFormat = "12h" | "24h";
export type TodoPriority = "low" | "medium" | "high";

export interface UserSettings {
  theme: ThemeName;
  clock_format: ClockFormat;
}

export interface Project {
  id: string;
  name: string;
  created_at: string;
}

export interface Tag {
  id: string;
  name: string;
  created_at: string;
}

export interface Todo {
  id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority: TodoPriority;
  completed: boolean;
  project_id?: string | null;
  created_at: string;
}

export type SegregatedItemType = "note" | "document" | "diagram";

export interface SegregatedItem {
  id: string;
  document_id: string;
  project_id: string;
  type: "note" | "document" | "architecture_diagram";
  content: string;
  page_number?: number | null;
  created_at: string;
  tags?: Tag[];
}

export interface ImageAsset {
  id: string;
  user_id: string;
  project_id?: string | null;
  storage_path: string;
  filename: string;
  uploaded_at: string;
}

export interface DocumentStatus {
  id: string;
  project_id?: string | null;
  filename: string;
  storage_path: string;
  status: "processing" | "completed" | "failed";
  uploaded_at: string;
}
