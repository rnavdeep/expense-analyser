import axios from 'axios'
import type { DeadLetterJobDto } from '@/models/DeadLetter'
const BASE_URL = import.meta.env.VITE_APP_API_URL

const API_URL = BASE_URL + '/Textract' // Set your API URL here

class ExtractService {
  /**
   *
   * @param data : (string expenseId, string docId)
   * @returns : jobId of the job started and monitored in background
   */
  async StartExpenseAnalysis(data: any): Promise<string> {
    try {
      const response = await axios.post(
        `${API_URL}/expense/${data.expenseId}/doc/${data.docId}`,
        data,
        {
          withCredentials: true,
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }
      )
      return response.data.jobId
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(error.response?.data?.message || 'Failed to create expense')
      }
      throw new Error('An unexpected error occurred')
    }
  }

  /**
   * @returns jobs that exhausted retries and were dead-lettered, newest first
   */
  async GetDeadLetterJobs(): Promise<DeadLetterJobDto[]> {
    try {
      const response = await axios.get(`${API_URL}/deadletter`, {
        withCredentials: true
      })
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          throw new Error('404')
        }
        throw new Error(error.response?.data?.message || 'Failed to fetch dead-letter jobs')
      }
      throw new Error('An unexpected error occurred')
    }
  }

  /**
   * @param jobResultId the dead-lettered job's id
   * @returns the id of the freshly started retry job
   */
  async RetryDeadLetterJob(jobResultId: string): Promise<string> {
    try {
      const response = await axios.post(`${API_URL}/deadletter/${jobResultId}/retry`, null, {
        withCredentials: true
      })
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(error.response?.data?.message || 'Failed to retry dead-letter job')
      }
      throw new Error('An unexpected error occurred')
    }
  }
}

export default new ExtractService()
