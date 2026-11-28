<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="page-title">Notifications</h1>
        <p class="page-sub">Friend requests and receipt updates.</p>
      </div>
    </header>

    <div class="notif-card">
      <!-- Empty -->
      <div v-if="notifications.length === 0" class="notif-empty">
        <v-icon size="28" class="notif-empty-icon">mdi-bell-outline</v-icon>
        <p>You're all caught up.</p>
      </div>

      <!-- Groups: pending friend requests first, then by day -->
      <template v-else>
        <section v-for="group in groups" :key="group.label" class="notif-group">
          <h2 class="notif-group-label">
            {{ group.label }}
            <span class="notif-group-count">{{ group.items.length }}</span>
          </h2>
          <ul class="notif-list">
            <li
              v-for="n in group.items"
              :key="n.id"
              :class="['notif-row', n.isRead ? 'is-read' : 'is-unread']"
            >
              <span class="notif-dot" :class="{ active: !n.isRead }"></span>
              <div class="notif-icon">
                <v-icon size="20">{{
                  n.isFriendRequest == 1 ? 'mdi-account-plus' : 'mdi-receipt-text'
                }}</v-icon>
              </div>

              <div class="notif-text">
                <p class="notif-title">{{ n.title }}</p>
                <p class="notif-message">{{ n.message }}</p>
              </div>

              <time class="notif-time" :datetime="n.createdAt">{{ timeLabel(n.createdAt) }}</time>

              <div class="notif-actions">
                <!-- Accept button for friend requests -->
                <v-btn
                  v-if="n.isFriendRequest !== null && n.isFriendRequest == 1"
                  color="secondary"
                  size="small"
                  @click="acceptRequest(n.id)"
                >
                  Accept request
                </v-btn>

                <!-- Read state for regular notifications -->
                <template v-else-if="n.isFriendRequest == null || n.isFriendRequest == 0">
                  <v-icon v-if="n.isRead" class="notif-status notif-status--read"
                    >mdi-check-circle</v-icon
                  >
                  <v-icon v-else class="notif-status">mdi-eye-outline</v-icon>
                </template>
              </div>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, computed } from 'vue'
import { useNotificationStore } from '../stores/Notifications'
import { useFriendsStore } from '../stores/Friends'

export default defineComponent({
  name: 'eaNotifications',
  setup() {
    const notificationStore = useNotificationStore()
    const friendStore = useFriendsStore()

    notificationStore.GetAllNotifications()

    const notifications = computed(() => notificationStore.notifications)

    type Notification = (typeof notificationStore.notifications)[number]
    const toTime = (value: string): number => {
      const t = new Date(value).getTime()
      return Number.isNaN(t) ? 0 : t
    }
    const isSameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()

    // Pending friend requests need an action, so they sit above everything else.
    // The rest split into Today and Earlier, newest first.
    const groups = computed(() => {
      const now = new Date()
      const sorted = [...notifications.value].sort(
        (a, b) => toTime(b.createdAt) - toTime(a.createdAt)
      )
      const requests: Notification[] = []
      const today: Notification[] = []
      const earlier: Notification[] = []
      for (const n of sorted) {
        if (n.isFriendRequest == 1) requests.push(n)
        else if (toTime(n.createdAt) && isSameDay(new Date(n.createdAt), now)) today.push(n)
        else earlier.push(n)
      }
      return [
        { label: 'Friend requests', items: requests },
        { label: 'Today', items: today },
        { label: 'Earlier', items: earlier }
      ].filter((group) => group.items.length > 0)
    })

    // "14:05" for today, "21 Nov" this year, "21 Nov 2025" otherwise.
    const timeLabel = (value: string): string => {
      const t = toTime(value)
      if (!t) return ''
      const date = new Date(t)
      const now = new Date()
      if (isSameDay(date, now)) {
        return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      }
      return date.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
      })
    }

    const acceptRequest = async (id: string) => {
      await friendStore.acceptRequest(id)
      await notificationStore.GetAllNotifications()
    }

    return {
      notifications,
      groups,
      timeLabel,
      acceptRequest
    }
  }
})
</script>

<style scoped>
.notif-card {
  background: var(--ea-surface);
  border: 1px solid var(--ea-border);
  border-radius: 16px;
  overflow: hidden;
}

.notif-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 56px 24px;
  color: var(--ea-muted);
}

.notif-empty-icon {
  color: var(--ea-emerald);
}

.notif-group + .notif-group {
  border-top: 1px solid var(--ea-border);
}

.notif-group-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 14px 20px 6px;
  font-family: var(--ea-display);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ea-muted);
}

.notif-group-count {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--ea-paper);
  border: 1px solid var(--ea-border);
  letter-spacing: 0;
}

.notif-time {
  font-size: 12.5px;
  color: var(--ea-muted);
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.notif-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.notif-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--ea-border);
  transition: background 0.15s ease;
}
.notif-row:last-child {
  border-bottom: none;
}
.notif-row:hover {
  background: var(--ea-paper);
}
.notif-row.is-unread {
  background: var(--ea-emerald-tint);
}
.notif-row.is-unread:hover {
  background: var(--ea-emerald-tint-strong);
}

.notif-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: transparent;
  flex-shrink: 0;
}
.notif-dot.active {
  background: var(--ea-emerald);
}

.notif-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--ea-paper);
  border: 1px solid var(--ea-border);
  color: var(--ea-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.notif-text {
  flex-grow: 1;
  min-width: 0;
}

.notif-title {
  font-family: var(--ea-display);
  font-weight: 600;
  color: var(--ea-ink);
  font-size: 15px;
}

.notif-message {
  font-size: 14px;
  color: var(--ea-muted);
  margin-top: 2px;
}

.notif-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.notif-status {
  color: var(--ea-muted);
}
.notif-status--read {
  color: var(--ea-emerald);
}
</style>
