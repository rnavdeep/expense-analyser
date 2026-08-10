import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DeadLetterQueue from '../DeadLetterQueue.vue'

vi.mock('@/services/ExtractService', () => ({
  default: {
    GetDeadLetterJobs: vi.fn(),
    RetryDeadLetterJob: vi.fn()
  }
}))

import ExtractService from '@/services/ExtractService'

const GetDeadLetterJobs = ExtractService.GetDeadLetterJobs as ReturnType<typeof vi.fn>
const RetryDeadLetterJob = ExtractService.RetryDeadLetterJob as ReturnType<typeof vi.fn>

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

const mountQueue = async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = shallowMount(DeadLetterQueue, { global: { plugins: [pinia] } })
  await flushPromises()
  return wrapper
}

describe('DeadLetterQueue.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows a loading spinner before jobs resolve', async () => {
    GetDeadLetterJobs.mockReturnValue(new Promise(() => {}))
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = shallowMount(DeadLetterQueue, { global: { plugins: [pinia] } })
    await flushPromises()

    expect((wrapper.vm as any).isLoading).toBe(true)
    expect(wrapper.text()).toContain('Loading failed jobs')
  })

  it('renders the empty state when there are no failed jobs', async () => {
    GetDeadLetterJobs.mockResolvedValue([])
    const wrapper = await mountQueue()

    expect(wrapper.text()).toContain('No failed jobs.')
  })

  it('renders the error state, not the empty state, on a non-404 failure', async () => {
    GetDeadLetterJobs.mockRejectedValue(new Error('Failed to fetch dead-letter jobs'))
    const wrapper = await mountQueue()

    expect(wrapper.text()).toContain('Failed to fetch dead-letter jobs')
    expect(wrapper.text()).not.toContain('No failed jobs.')
  })

  it('loads and lists dead-lettered jobs', async () => {
    GetDeadLetterJobs.mockResolvedValue(jobs)
    const wrapper = await mountQueue()

    expect(GetDeadLetterJobs).toHaveBeenCalled()
    expect((wrapper.vm as any).jobs).toEqual(jobs)
  })

  it('retry dispatches the store action and removes the row locally', async () => {
    GetDeadLetterJobs.mockResolvedValue(jobs)
    RetryDeadLetterJob.mockResolvedValue('new-job-id')
    const wrapper = await mountQueue()
    const vm = wrapper.vm as any
    expect(vm.jobs).toHaveLength(1)

    await vm.retryJob('j1')

    expect(RetryDeadLetterJob).toHaveBeenCalledWith('j1')
    expect(vm.jobs).toHaveLength(0)
    expect(GetDeadLetterJobs).toHaveBeenCalledTimes(1)
  })
})
