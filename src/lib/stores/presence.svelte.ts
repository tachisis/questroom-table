import { TABLE_PARTICIPANTS, type ProfileId } from '../auth/profiles.ts'
import { supabase } from '../supabase/client.ts'

let online = $state<ProfileId[]>([])

function syncOnlineProfiles(presence: Record<string, unknown>) {
  online = TABLE_PARTICIPANTS.map((profile) => profile.id).filter((profileId) => Object.hasOwn(presence, profileId))
}

export function initPresence(profileId: ProfileId) {
  online = []
  const channel = supabase
    .channel('questroom-table-presence', { config: { presence: { key: profileId } } })
    .on('presence', { event: 'sync' }, () => syncOnlineProfiles(channel.presenceState()))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        syncOnlineProfiles(channel.presenceState())
        void channel.track({ profileId }).then((trackStatus) => {
          if (trackStatus === 'ok') syncOnlineProfiles(channel.presenceState())
          else online = online.filter((id) => id !== profileId)
        })
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        online = []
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
