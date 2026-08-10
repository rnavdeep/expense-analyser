import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDocumentStore } from '@/stores/Document'

const deleteDocumentMock = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const createPresignedUploadMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ documentId: 'd1', uploadUrl: 'https://s3.example.com/d1', expiresAt: '2026-08-10T00:00:00Z' })
)
const putFileToS3Mock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
const confirmUploadMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ id: 'd1', name: 'doc1.pdf', url: 'https://cdn.example.com/d1', jobStatus: null })
)

vi.mock('@/services/DocumentService', () => ({
  default: {
    DeleteDocument: deleteDocumentMock,
    CreatePresignedUpload: createPresignedUploadMock,
    PutFileToS3: putFileToS3Mock,
    ConfirmUpload: confirmUploadMock
  }
}))

describe('Document store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    createPresignedUploadMock.mockResolvedValue({
      documentId: 'd1',
      uploadUrl: 'https://s3.example.com/d1',
      expiresAt: '2026-08-10T00:00:00Z'
    })
    putFileToS3Mock.mockResolvedValue(undefined)
    confirmUploadMock.mockResolvedValue({
      id: 'd1',
      name: 'doc1.pdf',
      url: 'https://cdn.example.com/d1',
      jobStatus: null
    })
  })

  it('deleteDocument removes item from state', async () => {
    const store = useDocumentStore()
    store.documents = [{ id: 'd1', name: 'doc1', url: 'u' } as any]

    await store.deleteDocument('d1')

    expect(store.documents).toHaveLength(0)
    expect(deleteDocumentMock).toHaveBeenCalledWith('d1')
  })

  it('uploadExpenseDoc validates required fields', async () => {
    const store = useDocumentStore()
    await expect(store.uploadExpenseDoc('', null as any)).rejects.toThrow(
      'All fields are required to upload an expense document.'
    )
  })

  it('uploadExpenseDoc rejects a bad file before any network call', async () => {
    const store = useDocumentStore()
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' })

    await expect(store.uploadExpenseDoc('e1', file)).rejects.toThrow()

    expect(createPresignedUploadMock).not.toHaveBeenCalled()
    expect(store.alertMessage).not.toBe('')
  })

  it('uploadExpenseDoc runs presign -> PUT -> confirm and pushes the mapped doc', async () => {
    const store = useDocumentStore()
    const file = new File(['content'], 'doc1.pdf', { type: 'application/pdf' })

    await store.uploadExpenseDoc('e1', file)

    expect(createPresignedUploadMock).toHaveBeenCalledWith({
      expenseId: 'e1',
      fileName: 'doc1.pdf',
      contentType: 'application/pdf',
      fileSize: file.size
    })
    expect(putFileToS3Mock).toHaveBeenCalledWith('https://s3.example.com/d1', file, expect.any(Function))
    expect(confirmUploadMock).toHaveBeenCalledWith('d1')
    expect(store.documents).toHaveLength(1)
    expect(store.documents[0]).toMatchObject({ id: 'd1', name: 'doc1.pdf', url: 'https://cdn.example.com/d1' })
    expect(store.alertMessage).toBe('Success')
    expect(store.loading).toBe(false)
  })

  it('uploadExpenseDoc surfaces and rethrows a failure from the upload sequence', async () => {
    createPresignedUploadMock.mockRejectedValue(new Error('Failed to presign document upload'))
    const store = useDocumentStore()
    const file = new File(['content'], 'doc1.pdf', { type: 'application/pdf' })

    await expect(store.uploadExpenseDoc('e1', file)).rejects.toThrow('Failed to presign document upload')

    expect(store.alertMessage).toBe('Failed to presign document upload')
    expect(store.documents).toHaveLength(0)
    expect(store.loading).toBe(false)
  })
})
