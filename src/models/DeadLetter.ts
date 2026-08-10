export interface DeadLetterJobDto {
  id: string
  expenseId: string
  expenseTitle: string
  documentId: string
  documentFileName: string
  retryCount: number
  lastError: string
  createdAt: string
}
