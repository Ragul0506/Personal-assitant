"use client";

import { FileUp, Loader2, UploadCloud } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useUploadPDF } from "@/hooks/useUploadPDF";
import { cn } from "@/lib/utils";

interface UploadDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UploadDialog({ projectId, open, onOpenChange }: UploadDialogProps) {
  const upload = useUploadPDF(projectId);

  const onDrop = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (file) {
        upload.mutate(file);
      }
    },
    [upload],
  );

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024,
    disabled: upload.status === "uploading" || upload.status === "processing",
  });

  useEffect(() => {
    if (upload.status === "completed") {
      const timeout = window.setTimeout(() => {
        onOpenChange(false);
        upload.resetUpload();
      }, 900);
      return () => window.clearTimeout(timeout);
    }
  }, [onOpenChange, upload]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <FileUp className="h-4 w-4" />
          Upload PDF
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <div>
          <h2 className="text-lg font-semibold">Upload PDF</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Drop a project document here. Processing starts immediately after upload.
          </p>
        </div>

        <div
          {...getRootProps()}
          className={cn(
            "flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed bg-background p-8 text-center transition-colors",
            isDragActive && "border-primary bg-primary/5",
            (upload.status === "uploading" || upload.status === "processing") && "cursor-wait opacity-80",
          )}
        >
          <input {...getInputProps()} />
          <div className="mb-4 rounded-full border bg-card p-3">
            {upload.status === "uploading" || upload.status === "processing" ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : (
              <UploadCloud className="h-6 w-6 text-primary" />
            )}
          </div>
          <div className="font-medium">
            {isDragActive ? "Drop the PDF" : "Drag a PDF here, or click to browse"}
          </div>
          <div className="mt-1 text-sm text-muted-foreground">PDF only, up to 10 MB</div>
        </div>

        <div className="space-y-2">
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${upload.progress}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span className="capitalize">{upload.status}</span>
            <span>{upload.progress}%</span>
          </div>
        </div>

        {upload.error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {upload.error.message}
          </div>
        )}
        {fileRejections[0] && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {fileRejections[0].errors[0]?.message ?? "File rejected"}
          </div>
        )}
        {upload.documentId && (
          <div className="truncate text-xs text-muted-foreground">Document ID: {upload.documentId}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
