<template>
  <div class="dead-letter-queue">
    <header class="dlq-header">
      <h1 class="dlq-title">Failed Jobs</h1>
      <p class="dlq-subtitle">Documents that exhausted automatic processing retries</p>
    </header>

    <div v-if="error" class="dlq-state error-state">
      <v-icon size="28" color="secondary">mdi-alert-circle-outline</v-icon>
      <p class="state-msg">{{ error }}</p>
      <button type="button" class="state-btn" @click="load">Retry</button>
    </div>

    <div v-else-if="isLoading && !jobs.length" class="dlq-state">
      <v-progress-circular indeterminate color="secondary" size="32" />
      <p class="state-msg">Loading failed jobs…</p>
    </div>

    <p v-else-if="!jobs.length" class="dlq-state state-msg">No failed jobs.</p>

    <v-data-table v-else :headers="headers" :items="jobs" item-value="id" class="dlq-table">
      <template v-slot:[retryCountSlotName]="{ item }">
        <span class="status-pill status-pill--failed">{{ item.retryCount }}</span>
      </template>
      <template v-slot:[lastErrorSlotName]="{ item }">
        <span class="dlq-error-text">{{ item.lastError }}</span>
      </template>
      <template v-slot:[createdAtSlotName]="{ item }">
        {{ formatDate(item.createdAt) }}
      </template>
      <template v-slot:[actionsSlotName]="{ item }">
        <v-btn
          size="small"
          color="primary"
          :loading="retryingId === item.id"
          @click="retryJob(item.id)"
          >Retry</v-btn
        >
      </template>
    </v-data-table>
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useDeadLetterStore } from '../stores/DeadLetter'

export default defineComponent({
  name: 'eaDeadLetterQueue',
  setup() {
    const store = useDeadLetterStore()
    const { jobs, isLoading, error, retryingId } = storeToRefs(store)

    const headers = [
      { title: 'Expense', key: 'expenseTitle' },
      { title: 'Document', key: 'documentFileName' },
      { title: 'Retry count', key: 'retryCount' },
      { title: 'Last error', key: 'lastError' },
      { title: 'Created at', key: 'createdAt' },
      { title: 'Actions', key: 'actions', sortable: false }
    ]

    // v-data-table's item.<key> slot names contain a dot, which eslint-plugin-vue's
    // v-slot parser mistakes for a modifier unless passed through a dynamic argument.
    const retryCountSlotName = 'item.retryCount'
    const lastErrorSlotName = 'item.lastError'
    const createdAtSlotName = 'item.createdAt'
    const actionsSlotName = 'item.actions'

    const load = () => store.loadDeadLetterJobs()

    onMounted(load)

    const retryJob = (jobResultId: string) => store.retryJob(jobResultId)

    const formatDate = (iso: string) =>
      new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

    return {
      jobs,
      isLoading,
      error,
      retryingId,
      headers,
      retryCountSlotName,
      lastErrorSlotName,
      createdAtSlotName,
      actionsSlotName,
      load,
      retryJob,
      formatDate
    }
  }
})
</script>

<style scoped>
.dead-letter-queue {
  max-width: 960px;
  margin: 0 auto;
  padding: 32px 24px 56px;
  width: 100%;
  box-sizing: border-box;
}

.dlq-header {
  margin-bottom: 20px;
}

.dlq-title {
  font-family: var(--ea-display);
  font-weight: 600;
  font-size: 28px;
  letter-spacing: -0.02em;
  color: var(--ea-ink);
  margin: 0 0 4px;
}

.dlq-subtitle {
  font-size: 14px;
  color: var(--ea-muted);
  margin: 0;
}

.dlq-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 240px;
  text-align: center;
}

.state-msg {
  font-size: 14px;
  color: var(--ea-muted);
  margin: 0;
}

.state-btn {
  border: 1px solid var(--ea-border);
  background: var(--ea-surface);
  color: var(--ea-ink);
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
}

.dlq-table {
  background: var(--ea-surface);
  border: 1px solid var(--ea-border);
  border-radius: 12px;
}

.dlq-error-text {
  display: inline-block;
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ea-muted);
}

.status-pill {
  font-family: var(--ea-mono);
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  white-space: nowrap;
}

.status-pill--failed {
  background: rgba(220, 38, 38, 0.1);
  color: #dc2626;
}
</style>
