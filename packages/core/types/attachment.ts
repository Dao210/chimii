export interface Attachment {
  id: string;
  workspace_id: string;
  uploader_type: string;
  uploader_id: string;
  filename: string;
  url: string;
  download_url: string;
  /** Durable attachment URL for feedback. */
  markdown_url: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
}
