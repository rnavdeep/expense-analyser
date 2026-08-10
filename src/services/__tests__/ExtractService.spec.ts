import axios from 'axios'
import { describe, expect, it, vi } from 'vitest'
import ExtractService from '../ExtractService'

vi.mock('axios')

describe('ExtractService', () => {
  it('StartExpenseAnalysis returns jobId', async () => {
    ;(axios as any).post = vi.fn().mockResolvedValue({ data: { jobId: 'job-1' } })

    const jobId = await ExtractService.StartExpenseAnalysis({ expenseId: 'e1', docId: 'd1' })

    expect(jobId).toBe('job-1')
  })

  it('GetDeadLetterJobs returns the list of dead-lettered jobs', async () => {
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
    ;(axios as any).get = vi.fn().mockResolvedValue({ data: jobs })

    const result = await ExtractService.GetDeadLetterJobs()

    expect(result).toEqual(jobs)
    expect((axios as any).get).toHaveBeenCalledWith(
      expect.stringContaining('/Textract/deadletter'),
      expect.objectContaining({ withCredentials: true })
    )
  })

  it('GetDeadLetterJobs rethrows 404 as a plain "404" error', async () => {
    const err: any = new Error('request failed')
    err.response = { status: 404 }
    ;(axios as any).get = vi.fn().mockRejectedValue(err)
    ;(axios as any).isAxiosError = () => true

    await expect(ExtractService.GetDeadLetterJobs()).rejects.toThrow('404')
  })

  it('GetDeadLetterJobs surfaces the API error message on a non-404 failure', async () => {
    const err: any = new Error('request failed')
    err.response = { data: { message: 'Boom' } }
    ;(axios as any).get = vi.fn().mockRejectedValue(err)
    ;(axios as any).isAxiosError = () => true

    await expect(ExtractService.GetDeadLetterJobs()).rejects.toThrow('Boom')
  })

  it('RetryDeadLetterJob posts to the retry endpoint and returns the new job id', async () => {
    ;(axios as any).post = vi.fn().mockResolvedValue({ data: 'job-2' })

    const jobId = await ExtractService.RetryDeadLetterJob('j1')

    expect(jobId).toBe('job-2')
    expect((axios as any).post).toHaveBeenCalledWith(
      expect.stringContaining('/Textract/deadletter/j1/retry'),
      null,
      expect.objectContaining({ withCredentials: true })
    )
  })

  it('RetryDeadLetterJob surfaces the API error message on failure', async () => {
    const err: any = new Error('request failed')
    err.response = { data: { message: 'Retry failed' } }
    ;(axios as any).post = vi.fn().mockRejectedValue(err)
    ;(axios as any).isAxiosError = () => true

    await expect(ExtractService.RetryDeadLetterJob('j1')).rejects.toThrow('Retry failed')
  })
})
