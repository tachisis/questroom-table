import type { ProfileId } from '../repositories/profiles.ts'
import { supabase } from '../supabase/client.ts'
import { profiles } from './profiles.svelte.ts'

// Keys of the channel as they come; the list of participants may arrive later
let present = $state.raw<ProfileId[]>([])
const online = $derived(profiles.participants.map((profile) => profile.id).filter((id) => present.includes(id)))

function syncOnlineProfiles(presence: Record<string, unknown>) {
  present = Object.keys(presence)
}

export function initPresence(profileId: ProfileId) {
  present = []
  let stopped = false
  // Private: the policies on realtime.messages let in only accounts with a profile
  const channel = supabase
    .channel('questroom-table-presence', { config: { private: true, presence: { key: profileId } } })
    .on('presence', { event: 'sync' }, () => syncOnlineProfiles(channel.presenceState()))
  const subscribe = () => {
    if (stopped) return
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        syncOnlineProfiles(channel.presenceState())
        void channel.track({ profileId }).then((trackStatus) => {
          if (trackStatus === 'ok') syncOnlineProfiles(channel.presenceState())
          else present = present.filter((id) => id !== profileId)
        })
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        present = []
      }
    })
  }
  // A saved session opens the section before the socket has its token, and a guest may not join a private channel
  supabase.realtime.setAuth().then(subscribe, subscribe)

  return () => {
    stopped = true
    void supabase.removeChannel(channel)
  }
}

export const presence = {
  get online() {
    return online
  },
}
