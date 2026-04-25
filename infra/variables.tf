variable "project_id" {
  description = "GCP project ID where all resources will be created"
  type        = string
}

variable "region" {
  description = "GCP region for all resources (Artifact Registry, Cloud Run, secrets)"
  type        = string
  default     = "us-central1"
}

variable "service_name" {
  description = "Cloud Run service name (also used as the SA account-id prefix)"
  type        = string
  default     = "devvault-api"
}

variable "repo_name" {
  description = "Artifact Registry repository name"
  type        = string
  default     = "devvault-repo"
}
