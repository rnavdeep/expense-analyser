import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Notifications from '../Notifications.vue'

const notificationStoreMock = vi.hoisted(() => ({
  notifications: [] as any[],
  GetAllNotifications: vi.fn().mockResolvedValue(undefined)
}))

const friendsStoreMock = vi.hoisted(() => ({
  acceptRequest: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('@/stores/Notifications', () => ({ useNotificationStore: () => notificationStoreMock }))
vi.mock('@/stores/Friends', () => ({ useFriendsStore: () => friendsStoreMock }))

describe('Notifications.vue', () => {
  it('loads notifications and accepts request', async () => {
    const wrapper = shallowMount(Notifications)
    await flushPromises()

    expect(notificationStoreMock.GetAllNotifications).toHaveBeenCalled()

    await (wrapper.vm as any).acceptRequest('req-1')
    expect(friendsStoreMock.acceptRequest).toHaveBeenCalledWith('req-1')
  })

  afterEach(() => {
    vi.useRealTimers()
    notificationStoreMock.notifications = []
  })

  it('puts friend requests first, then splits the rest into Today and Earlier, newest first', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 28, 15, 0))
    notificationStoreMock.notifications = [
      { id: 'old', createdAt: new Date(2026, 10, 20, 9, 0).toISOString(), isRead: 1, isFriendRequest: 0 },
      { id: 'req', createdAt: new Date(2026, 10, 1, 9, 0).toISOString(), isRead: 0, isFriendRequest: 1 },
      { id: 'am', createdAt: new Date(2026, 10, 28, 9, 0).toISOString(), isRead: 0, isFriendRequest: null },
      { id: 'pm', createdAt: new Date(2026, 10, 28, 14, 0).toISOString(), isRead: 0, isFriendRequest: 0 }
    ]
    const wrapper = shallowMount(Notifications)
    const groups = (wrapper.vm as any).groups

    expect(groups.map((g: any) => g.label)).toEqual(['Friend requests', 'Today', 'Earlier'])
    expect(groups[0].items.map((n: any) => n.id)).toEqual(['req'])
    expect(groups[1].items.map((n: any) => n.id)).toEqual(['pm', 'am'])
    expect(groups[2].items.map((n: any) => n.id)).toEqual(['old'])
    expect(wrapper.findAll('.notif-group')).toHaveLength(3)
  })

  it('leaves out empty groups and labels older items with a date', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 28, 15, 0))
    notificationStoreMock.notifications = [
      { id: 'old', createdAt: new Date(2025, 5, 3, 9, 0).toISOString(), isRead: 1, isFriendRequest: 0 }
    ]
    const wrapper = shallowMount(Notifications)
    const vm = wrapper.vm as any

    expect(vm.groups.map((g: any) => g.label)).toEqual(['Earlier'])
    expect(vm.timeLabel(new Date(2025, 5, 3, 9, 0).toISOString())).toContain('2025')
    expect(vm.timeLabel('not a date')).toBe('')
  })
})
