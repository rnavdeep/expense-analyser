export class DocumentDialogDto {
  id: string
  name: string
  url: string
  jobStatus: any
  constructor(id: string, name: string, url: string, jobStatus: any) {
    this.id = id
    this.name = name
    this.url = url
    this.jobStatus = jobStatus
  }
}

export interface PresignedUploadRequest {
  expenseId: string
  fileName: string
  contentType: string
  fileSize: number
}

export interface PresignedUploadResponse {
  documentId: string
  uploadUrl: string
  expiresAt: string
}

export interface UploadedDocumentDto {
  id: string
  name: string
  url: string
  jobStatus: any
}
