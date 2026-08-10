import { defineStore } from 'pinia'
import ExtractService from '@/services/ExtractService'
import type { DeadLetterJobDto } from '@/models/DeadLetter'

interface DeadLetterState {
  jobs: DeadLetterJobDto[]
  isLoading: boolean
  error: string | null
  retryingId: string | null
}

export const useDeadLetterStore = defineStore('DeadLetter', {
  state: (): DeadLetterState => ({
    jobs: [],
    isLoading: false,
    error: null,
    retryingId: null
  }),

  actions: {
    async loadDeadLetterJobs(): Promise<void> {
      this.isLoading = true
      this.error = null
      try {
        this.jobs = await ExtractService.GetDeadLetterJobs()
      } catch (error) {
        if (error instanceof Error && error.message === '404') {
          this.jobs = []
        } else {
          this.error = error instanceof Error ? error.message : 'Failed to load dead-letter jobs'
        }
      } finally {
        this.isLoading = false
      }
    },

    async retryJob(jobResultId: string): Promise<void> {
      this.retryingId = jobResultId
      this.error = null
      try {
        await ExtractService.RetryDeadLetterJob(jobResultId)
        // The dead-lettered row isn't deleted or flipped server-side by a retry, so a
        // fresh GET would still return it — drop it locally instead of re-fetching.
        this.jobs = this.jobs.filter((job) => job.id !== jobResultId)
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'Failed to retry job'
      } finally {
        this.retryingId = null
      }
    }
  }
})
