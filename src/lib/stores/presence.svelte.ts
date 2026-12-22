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
  const channel = supabase
    .channel('questroom-table-presence', { config: { presence: { key: profileId } } })
    .on('presence', { event: 'sync' }, () => syncOnlineProfiles(channel.presenceState()))
    .subscribe((status) => {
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

  return () => {
    void supabase.removeChannel(channel)
  }
}

export const presence = {
  get online() {
    return online
  },
}
