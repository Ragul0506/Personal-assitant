# =============================================================================
# DevVault – Google Cloud Infrastructure
# Manages: Artifact Registry, Secret Manager, Cloud Run, IAM
#
# One-time bootstrap:
#   terraform init
#   terraform apply -var-file="terraform.tfvars"
#
# After first apply, populate secret values:
#   echo -n "your-value" | gcloud secrets versions add SUPABASE_URL --data-file=-
#   echo -n "your-value" | gcloud secrets versions add SUPABASE_KEY --data-file=-
#   echo -n "your-value" | gcloud secrets versions add GEMINI_API_KEY --data-file=-
# =============================================================================

terraform {
  required_version = ">= 1.6"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }

  # Uncomment to store state in GCS (recommended for teams):
  # backend "gcs" {
  #   bucket = "your-tfstate-bucket"
  #   prefix = "devvault/state"
  # }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# =============================================================================
# Enable required GCP APIs
# =============================================================================
resource "google_project_service" "apis" {
  for_each = toset([
    "run.googleapis.com",
    "artifactregistry.googleapis.com",
    "secretmanager.googleapis.com",
    "iam.googleapis.com",
  ])

  service            = each.key
  disable_on_destroy = false
}

# =============================================================================
# Artifact Registry – Docker repository
# =============================================================================
resource "google_artifact_registry_repository" "devvault" {
  repository_id = var.repo_name
  location      = var.region
  format        = "DOCKER"
  description   = "DevVault container images"

  depends_on = [google_project_service.apis]
}

# =============================================================================
# Service Account – identity the Cloud Run container runs as
# =============================================================================
resource "google_service_account" "cloudrun_sa" {
  account_id   = "${var.service_name}-sa"
  display_name = "DevVault Cloud Run Service Account"
}

# =============================================================================
# Secret Manager – create secret resources
# (Actual secret values are added via gcloud after first apply)
# =============================================================================
resource "google_secret_manager_secret" "supabase_url" {
  secret_id = "SUPABASE_URL"
  replication { auto {} }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "supabase_key" {
  secret_id = "SUPABASE_KEY"
  replication { auto {} }
  depends_on = [google_project_service.apis]
}

resource "google_secret_manager_secret" "gemini_api_key" {
  secret_id = "GEMINI_API_KEY"
  replication { auto {} }
  depends_on = [google_project_service.apis]
}

# Grant the Cloud Run SA permission to read all three secrets
locals {
  secret_ids = [
    google_secret_manager_secret.supabase_url.secret_id,
    google_secret_manager_secret.supabase_key.secret_id,
    google_secret_manager_secret.gemini_api_key.secret_id,
  ]
}

resource "google_secret_manager_secret_iam_member" "cloudrun_sa_reader" {
  for_each = toset(local.secret_ids)

  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.cloudrun_sa.email}"
}

# =============================================================================
# Cloud Run v2 Service
# =============================================================================
resource "google_cloud_run_v2_service" "api" {
  name     = var.service_name
  location = var.region

  # Cloud Run will wait for a healthy /health response before routing traffic
  ingress = "INGRESS_TRAFFIC_ALL"

  template {
    service_account = google_service_account.cloudrun_sa.email

    scaling {
      min_instance_count = 0   # scale-to-zero keeps costs low
      max_instance_count = 10
    }

    containers {
      # Initial image; updated on every CI deploy via GitHub Actions
      image = "${var.region}-docker.pkg.dev/${var.project_id}/${var.repo_name}/${var.service_name}:latest"

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "2"
          # sentence-transformers + ChromaDB need >512Mi; 2Gi is comfortable
          memory = "2Gi"
        }
        # Startup CPU boost allows faster cold-start without paying for idle CPU
        cpu_idle          = true
        startup_cpu_boost = true
      }

      # ── Env vars pulled from Secret Manager (no plaintext in Terraform state) ─
      env {
        name = "SUPABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.supabase_url.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "SUPABASE_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.supabase_key.secret_id
            version = "latest"
          }
        }
      }

      env {
        name = "GEMINI_API_KEY"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.gemini_api_key.secret_id
            version = "latest"
          }
        }
      }

      env {
        name  = "ENVIRONMENT"
        value = "production"
      }
    }
  }

  depends_on = [
    google_artifact_registry_repository.devvault,
    google_secret_manager_secret_iam_member.cloudrun_sa_reader,
  ]
}

# =============================================================================
# Allow unauthenticated public traffic (auth handled at application level)
# =============================================================================
resource "google_cloud_run_v2_service_iam_binding" "public_invoker" {
  name     = google_cloud_run_v2_service.api.name
  location = var.region
  role     = "roles/run.invoker"
  members  = ["allUsers"]
}

# =============================================================================
# Outputs
# =============================================================================
output "cloud_run_url" {
  description = "Public URL of the deployed Cloud Run service"
  value       = google_cloud_run_v2_service.api.uri
}

output "artifact_registry_repo" {
  description = "Full Artifact Registry repository path"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${var.repo_name}"
}

output "cloudrun_service_account" {
  description = "Cloud Run service account email"
  value       = google_service_account.cloudrun_sa.email
}
