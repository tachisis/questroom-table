import { TABLE_PARTICIPANTS, type ProfileId } from '../auth/profiles.ts'
import { supabase } from '../supabase/client.ts'

let online = $state<ProfileId[]>([])

function syncOnlineProfiles(presence: Record<string, unknown>) {
  online = TABLE_PARTICIPANTS.map((profile) => profile.id).filter((profileId) => Object.hasOwn(presence, profileId))
}

export function initPresence(profileId: ProfileId) {
  online = []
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
          else online = online.filter((id) => id !== profileId)
        })
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        online = []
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
