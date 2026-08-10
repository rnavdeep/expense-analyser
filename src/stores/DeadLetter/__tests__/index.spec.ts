import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDeadLetterStore } from '@/stores/DeadLetter'

const getDeadLetterJobsMock = vi.hoisted(() => vi.fn())
const retryDeadLetterJobMock = vi.hoisted(() => vi.fn())

vi.mock('@/services/ExtractService', () => ({
  default: {
    GetDeadLetterJobs: getDeadLetterJobsMock,
    RetryDeadLetterJob: retryDeadLetterJobMock
  }
}))

const jobs = [
  {
    id: 'j1',
    expenseId: 'e1',
    expenseTitle: 'Coffee',
    documentId: 'd1',
    documentFileName: 'receipt.pdf',
    retryCount: 3,
    lastError: 'Textract timeout',
    createdAt: '2026-08-01T00:00:00Z'
  }
]

describe('DeadLetter store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('loadDeadLetterJobs populates jobs on success', async () => {
    getDeadLetterJobsMock.mockResolvedValue(jobs)
    const store = useDeadLetterStore()

    await store.loadDeadLetterJobs()

    expect(store.jobs).toEqual(jobs)
    expect(store.isLoading).toBe(false)
    expect(store.error).toBeNull()
  })

  it('loadDeadLetterJobs treats a 404 as an empty list, not an error', async () => {
    getDeadLetterJobsMock.mockRejectedValue(new Error('404'))
    const store = useDeadLetterStore()

    await store.loadDeadLetterJobs()

    expect(store.jobs).toEqual([])
    expect(store.error).toBeNull()
  })

  it('loadDeadLetterJobs sets error on a non-404 failure', async () => {
    getDeadLetterJobsMock.mockRejectedValue(new Error('Failed to fetch dead-letter jobs'))
    const store = useDeadLetterStore()

    await store.loadDeadLetterJobs()

    expect(store.jobs).toEqual([])
    expect(store.error).toBe('Failed to fetch dead-letter jobs')
  })

  it('retryJob removes the row locally on success without re-fetching', async () => {
    getDeadLetterJobsMock.mockResolvedValue(jobs)
    retryDeadLetterJobMock.mockResolvedValue('new-job-id')
    const store = useDeadLetterStore()
    await store.loadDeadLetterJobs()

    await store.retryJob('j1')

    expect(retryDeadLetterJobMock).toHaveBeenCalledWith('j1')
    expect(store.jobs).toHaveLength(0)
    expect(getDeadLetterJobsMock).toHaveBeenCalledTimes(1)
    expect(store.retryingId).toBeNull()
  })

  it('retryJob keeps the row and sets an error on failure', async () => {
    getDeadLetterJobsMock.mockResolvedValue(jobs)
    retryDeadLetterJobMock.mockRejectedValue(new Error('Failed to retry job'))
    const store = useDeadLetterStore()
    await store.loadDeadLetterJobs()

    await store.retryJob('j1')

    expect(store.jobs).toHaveLength(1)
    expect(store.error).toBe('Failed to retry job')
    expect(store.retryingId).toBeNull()
  })
})
