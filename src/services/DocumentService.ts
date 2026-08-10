import axios from 'axios'
import type {
  PresignedUploadRequest,
  PresignedUploadResponse,
  UploadedDocumentDto
} from '@/models/DocumentDialogDto'
const BASE_URL = import.meta.env.VITE_APP_API_URL

const API_URL = BASE_URL + '/Document' // Set your API URL here

class DocumentService {
  async DeleteDocument(docId: string): Promise<any> {
    try {
      const resp = await axios.delete(`${API_URL}/${docId}`, {
        withCredentials: true
      })
      return resp.status == 204
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(error.response?.data?.message || 'Failed to create expense')
      }
      throw new Error('An unexpected error occurred')
    }
  }

  /**
   * @param request expense/file metadata to presign an S3 PUT for
   * @returns the documentId and presigned S3 upload URL
   */
  async CreatePresignedUpload(request: PresignedUploadRequest): Promise<PresignedUploadResponse> {
    try {
      const response = await axios.post(`${API_URL}/presign`, request, {
        withCredentials: true
      })
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(error.response?.data?.message || 'Failed to presign document upload')
      }
      throw new Error('An unexpected error occurred')
    }
  }

  /**
   * PUTs the raw file bytes directly to S3 via the presigned URL. Not our API — no auth cookie.
   * @param uploadUrl the presigned S3 PUT URL
   * @param file the raw file to upload
   * @param onProgress optional callback receiving upload percentage (0-100)
   */
  async PutFileToS3(uploadUrl: string, file: File, onProgress?: (pct: number) => void): Promise<void> {
    await axios.put(uploadUrl, file, {
      headers: { 'Content-Type': file.type },
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          onProgress(Math.round((event.loaded / event.total) * 100))
        }
      }
    })
  }

  /**
   * @param docId the document id returned from CreatePresignedUpload
   * @returns the confirmed, uploaded document
   */
  async ConfirmUpload(docId: string): Promise<UploadedDocumentDto> {
    try {
      const response = await axios.post(`${API_URL}/${docId}/confirm`, null, {
        withCredentials: true
      })
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(error.response?.data?.message || 'Failed to confirm document upload')
      }
      throw new Error('An unexpected error occurred')
    }
  }
}

export default new DocumentService()
