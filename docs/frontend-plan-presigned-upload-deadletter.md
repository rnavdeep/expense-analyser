# Frontend catch-up for ExpenseApi branch `claude/expense-analyzer-interview-kfk0ew`

## Context

The backend repo (`/Users/navdeeprandhawa/Proj/ExpenseApi`, branch `claude/expense-analyzer-interview-kfk0ew`) added two features on top of `cb9b45b`:

1. **Presigned S3 uploads** — `DocumentController` gained `POST /Document/presign` and `POST /Document/{docId}/confirm`, letting the browser PUT file bytes straight to S3 instead of posting multipart form data through our API server. This is meant to *replace* the old upload path, not sit alongside it.
2. **Dead-letter queue for failed Textract jobs** — a circuit breaker + retry/dead-lettering pipeline was added to document processing. `TextractController` gained `GET /Textract/deadletter` (list jobs that exhausted retries) and `POST /Textract/deadletter/{jobResultId}/retry` (kick off a fresh job for one). There is currently no frontend surface for this at all — failed jobs are invisible to users today.

The frontend (this repo) has no code using either of these yet. Confirmed decisions from the user: (a) fully switch both existing upload entry points to the new presigned flow, no fallback to the old path; (b) the dead-letter view gets a real top-level nav entry, not a hidden/contextual link.

Backend is already merged on its branch — **no backend changes** are part of this plan.

---

## Feature 1: Presigned S3 upload

### New backend contract (already live)
- `POST /Document/presign` — body `{ ExpenseId, FileName, ContentType, FileSize }` → `{ DocumentId, UploadUrl, ExpiresAt }`. `UploadUrl` is a presigned S3 PUT URL (~15 min TTL).
- Client PUTs the raw `File` to `UploadUrl` directly (Content-Type header = file type). **No auth cookie** on this call — it's not our API.
- `POST /Document/{docId}/confirm` (no body) → `{ Id, Name, Url, JobStatus }` (idempotent; JobStatus is null right after upload).

### Files to change

**`src/models/DocumentDialogDto.ts`** — add types for the new request/response shapes (`PresignedUploadRequest`, `PresignedUploadResponse`, `UploadedDocumentDto`), camelCase to match every other DTO in this file (ASP.NET binds case-insensitively). Delete `CreateDocumentDto` — grep confirms its only two importers are the two call sites being rewritten below, no other references anywhere in `src/`.

**`src/utils/fileUpload.ts`** (new) — client-side validation mirroring the backend's `ValidateFileUpload` (extensions `.jpg .jpeg .png .pdf .docx`, max 10485760 bytes), so bad files are rejected before a network round trip:
```ts
export function validateDocumentFile(file: File): string | null
```

**`src/services/DocumentService.ts`** — add three methods following this file's existing try/catch + `axios.isAxiosError` convention:
- `CreatePresignedUpload(request: PresignedUploadRequest): Promise<PresignedUploadResponse>` — POST `${API_URL}/presign`, `withCredentials: true`.
- `PutFileToS3(uploadUrl: string, file: File, onProgress?): Promise<void>` — plain `axios.put(uploadUrl, file, { headers: { 'Content-Type': file.type } })`, deliberately **no** `withCredentials` and not using `API_URL` (this goes to S3, not our API). Wire `onUploadProgress` through an optional `onProgress(pct)` callback.
- `ConfirmUpload(docId: string): Promise<UploadedDocumentDto>` — POST `${API_URL}/${docId}/confirm`.

**`src/stores/Document/index.ts`** — rewrite `uploadExpenseDoc`. Signature changes from `uploadExpenseDoc(data: any)` to `uploadExpenseDoc(expenseId: string, file: File)`. Keep existing state field names (`documents`, `loading`, `alertMessage`) so templates don't need touching; add `uploadProgress: number` to state. Logic: validate file → `CreatePresignedUpload` → `PutFileToS3` (updating `uploadProgress`) → `ConfirmUpload` → push mapped `DocumentDialogDto` into `documents`, set `alertMessage = 'Success'`. On any failure, set `alertMessage` to the error and **rethrow** (the old action silently swallowed errors, which is why `ExpenseRow.vue`'s existing try/catch around this call never actually caught anything — this is a one-line bug fix bundled into the rewrite since every line here is already being touched). Drop the now-unused `ExpenseService` import from this store file.

**`src/components/DocumentUpload.vue`** (`uploadFile`, ~line 107) — drop the `CreateDocumentDto` import, call `docStore.uploadExpenseDoc(expenseId.value, file)` directly, wrap in try/catch (this component currently has none) so the rethrow above doesn't produce an unhandled rejection. Swap the indeterminate `v-progress-circular` for a determinate `v-progress-linear :model-value="uploadProgress"` bound to the new store field — cheap since the plumbing already exists, and this dialog is the one place users watch a bar while a file uploads directly from their browser rather than through our server.

**`src/components/ExpenseRow.vue`** (`onAttachDocument`, ~line 575) — drop `CreateDocumentDto` from the import at line 303 (keep `type DocumentDialogDto`), call `docStore.uploadExpenseDoc(props.expense.id, file)` instead of building a `CreateDocumentDto`. Leave the inline attach control's spinner indeterminate (small UI slot, a progress bar there is more noise than value).

**Leave alone (pre-existing, unrelated dead code):** `ExpenseService.UploadExpenseDoc` and `stores/Expense/index.ts`'s own `uploadExpenseDoc` action are already unused by any `.vue` file today (only `docStore.uploadExpenseDoc` — the one being rewritten — is actually called). Don't delete them as part of this change; that's a separate cleanup.

### Test updates
- `src/stores/Document/__tests__/index.spec.ts` — swap the `ExpenseService` mock for a `DocumentService` mock covering `CreatePresignedUpload`/`PutFileToS3`/`ConfirmUpload`; update the validation-guard test call to the new two-arg signature; add a test asserting the presign→PUT→confirm sequence pushes the mapped doc.
- `src/components/__tests__/ExpenseRow.spec.ts` — update the `uploadExpenseDoc` call assertion from an object arg to `('e1', file)`.
- `src/components/__tests__/DocumentUpload.spec.ts` — re-run; no direct-arg assertions expected to need changes.

---

## Feature 2: Dead-letter queue view

### New backend contract (already live)
- `GET /Textract/deadletter` → `DeadLetterJobDto[]` (`Id, ExpenseId, ExpenseTitle, DocumentId, DocumentFileName, RetryCount, LastError, CreatedAt`), newest first. **404 with empty body when there are zero** — treat as an empty list, not an error.
- `POST /Textract/deadletter/{jobResultId}/retry` (no body) → new job id (string). Important: the old dead-lettered row is **not** deleted or flipped by this call — it stays as history, so a fresh GET after a successful retry would still return it. The UI must optimistically drop the row from local state on success rather than re-fetching, or it'll look like retry did nothing.

### Files to add/change

**`src/models/DeadLetter.ts`** (new) — `DeadLetterJobDto` interface, camelCase, mirroring the backend fields above.

**`src/services/ExtractService.ts`** — extend (already targets `/Textract`, same base route):
- `GetDeadLetterJobs(): Promise<DeadLetterJobDto[]>` — GET `${API_URL}/deadletter`; on a 404 `axios` error, throw `new Error('404')` specifically so the store can distinguish "empty" from "real failure" (same pattern `CategoryService.GetCategories` / `stores/Category/index.ts` already use).
- `RetryDeadLetterJob(jobResultId: string): Promise<string>` — POST `${API_URL}/deadletter/${jobResultId}/retry`.

**`src/stores/DeadLetter/index.ts`** (new store, not folded into `Extract` — `Extract` today is a single stateless fire-and-forget action; a list-with-loading/error/retry domain follows this app's existing per-domain-store convention, e.g. `Category`, `Dashboard`). State: `jobs: DeadLetterJobDto[]`, `isLoading`, `error: string | null`, `retryingId: string | null`. Actions:
- `loadDeadLetterJobs()` — sets `isLoading`, calls the service, maps a `'404'` error to `jobs = []`, any other error to `this.error`.
- `retryJob(jobResultId: string)` — sets `retryingId`, calls the service, on success filters the row out of `this.jobs` locally (comment explaining why we don't re-fetch — see contract note above), on failure sets `this.error` and leaves the row in place.

**`src/components/DeadLetterQueue.vue`** (new) — follows the loading/error+Retry-button pattern already used in `Dashboard.vue`/`BalanceDetail.vue`:
- Error banner (`v-if="error"`) with a "Retry" button that reloads the whole list.
- Loading spinner (`v-else-if="isLoading && !jobs.length"`).
- Empty state (`v-else-if="!jobs.length"`) — "No failed jobs."
- Otherwise a `v-data-table` (columns: Expense, Document, Retry count, Last error, Created at, Actions) with a per-row "Retry" button (`:loading="retryingId === item.id"`) calling `store.retryJob(item.id)`. Use a new badge class (e.g. `.status-pill--failed`) rather than reusing `ExpenseRow.vue`'s Pending/Processed pill states — this is a distinct state space and out of scope to unify.

**`src/views/DeadLetterQueueView.vue`** (new) — thin wrapper, same shape as `CategoriesView.vue`:
```vue
<script setup lang="ts">
import eaDeadLetterQueue from '../components/DeadLetterQueue.vue'
</script>
<template><main><eaDeadLetterQueue /></main></template>
```

**`src/router/index.ts`** — add, following the existing route-object shape (see the `Categories` entry):
```ts
{
  path: '/failedJobs',
  name: 'DeadLetterQueue',
  component: () => import('../views/DeadLetterQueueView.vue'),
  meta: { requiresLogin: true, title: 'Failed Jobs', description: 'Documents that failed automatic processing' }
}
```

**`src/components/Navbar.vue`** — append to `navLinks` (~line 135-142): `{ title: 'Failed Jobs', to: '/failedJobs', icon: 'mdi-alert-octagon-outline' }`.

### Explicitly out of scope
- No change to `ExpenseRow.vue`/`ExpenseCard.vue`'s per-document status pill to add a "Failed" state — this view is self-contained for this pass.
- No polling or SignalR wiring for live dead-letter updates (`TextractNotificationService.ts` exists but isn't wired up anywhere today; not fixing that unrelated gap here).

### New tests
- `src/services/__tests__/ExtractService.spec.ts` — extend with `GetDeadLetterJobs` (including the 404→`'404'` case) and `RetryDeadLetterJob`.
- `src/stores/DeadLetter/__tests__/index.spec.ts` (new) — `loadDeadLetterJobs` success / 404-as-empty / generic-error; `retryJob` success (row removed) / failure (row kept, error set).
- `src/components/__tests__/DeadLetterQueue.spec.ts` (new) — loading→loaded rendering, retry button dispatches the store action.

---

## Verification

**Presigned upload:**
1. `npm run dev` against the backend on `claude/expense-analyzer-interview-kfk0ew`, log in, open an expense.
2. Attach a file via `ExpenseRow.vue`'s inline control and via the `DocumentUpload.vue` dialog. In devtools Network tab, confirm the sequence `POST /Document/presign` → `PUT <s3-url>` (no cookie header, correct Content-Type) → `POST /Document/{id}/confirm`, and that the document shows up in the list afterward.
3. Confirm `POST /Expense/{id}/uploadDoc` (the old path) is never called anymore.
4. Try a `.txt` file and a >10MB file — expect client-side rejection with no network call, error alert shown.
5. Run `npm run test:unit` (or the project's vitest command) for the updated `Document` store/component tests.

**Dead-letter queue:** a real dead-lettered row requires exhausting Textract retries, impractical to trigger on demand — rely primarily on unit tests plus:
1. Navigate to `/failedJobs` with zero dead-lettered jobs (backend 404s) — confirm the empty state renders, not the error banner (exercises the `'404' → []` branch, not the generic-error branch).
2. Confirm the nav link routes correctly.
3. Optionally stub the network response in devtools to return a fake `DeadLetterJobDto[]`, click Retry, and confirm the row disappears immediately without a follow-up GET.
4. Run `npm run test:unit` for the new `DeadLetter` store/component tests.
