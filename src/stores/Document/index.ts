import { defineStore } from 'pinia'
import DocumentService from '@/services/DocumentService'
import { DocumentDialogDto } from '@/models/DocumentDialogDto' // Import your DTO type
import { validateDocumentFile } from '@/utils/fileUpload'

// Define the Pinia store
export const useDocumentStore = defineStore('document', {
  state: () => ({
    documents: [] as DocumentDialogDto[],
    loading: false,
    alertMessage: '',
    uploadProgress: 0
  }),

  actions: {
    // Action to delete a document
    async deleteDocument(docId: string): Promise<void> {
      //   this.loading = true
      try {
        await DocumentService.DeleteDocument(docId)
        // Remove the document from the state after successful deletion
        this.documents = this.documents.filter((doc) => doc.id !== docId)
      } catch (error) {
        console.error('Error deleting document:', error)
        throw new Error('Failed to delete document')
      } finally {
        // this.loading = false
      }
    },
    async deleteDocumentFromExpense(docId: string): Promise<void> {
      try {
        await DocumentService.DeleteDocument(docId)
      } catch (error) {
        throw new Error('Failed to delete document')
      }
    },
    async uploadExpenseDoc(expenseId: string, file: File) {
      if (!expenseId || !file) {
        throw new Error('All fields are required to upload an expense document.')
      }

      const validationError = validateDocumentFile(file)
      if (validationError) {
        this.alertMessage = validationError
        throw new Error(validationError)
      }

      this.loading = true
      this.uploadProgress = 0
      try {
        const presigned = await DocumentService.CreatePresignedUpload({
          expenseId,
          fileName: file.name,
          contentType: file.type,
          fileSize: file.size
        })
        await DocumentService.PutFileToS3(presigned.uploadUrl, file, (pct) => {
          this.uploadProgress = pct
        })
        const confirmed = await DocumentService.ConfirmUpload(presigned.documentId)

        const doc = new DocumentDialogDto(confirmed.id, confirmed.name, confirmed.url, confirmed.jobStatus)
        this.documents.push(doc)
        this.alertMessage = 'Success'
      } catch (error) {
        this.alertMessage = error instanceof Error ? error.message : 'Failed to upload document'
        throw error
      } finally {
        this.loading = false
      }
    }
  },

  getters: {
    //to do
    allDocuments: (state) => state.documents
  }
})
