<script lang="ts">
  import type { ProfileId } from '../auth/profiles.ts'

  interface Props {
    online: ProfileId[]
    profileId?: ProfileId | null
    participants: { id: ProfileId; name: string }[]
  }

  let { online, profileId = null, participants }: Props = $props()
  const onlineCount = $derived(online.length)
</script>

<section class="online-players" aria-labelledby="online-players-title" data-testid="online-players">
  <h3 id="online-players-title" class="online-players-title" data-testid="online-players-title">
    За столом · {onlineCount} из {participants.length}
  </h3>
  <ul class="online-players-list">
    {#each participants as participant (participant.id)}
      {@const isOnline = online.includes(participant.id)}
      <li
        class="online-players-item"
        class:is-online={isOnline}
        class:is-offline={!isOnline}
        class:is-self={profileId === participant.id}
        data-profile-id={participant.id}
        data-status={isOnline ? 'online' : 'offline'}
      >
        <span class="online-players-status" aria-hidden="true"></span>
        <span class="online-players-name">{participant.name}</span>
        <span class="online-players-status-text">{isOnline ? 'в сети' : 'не в сети'}</span>
      </li>
    {/each}
  </ul>
</section>

<style>
  .online-players {
    width: 100%;
    display: grid;
    gap: 12px;
  }

  .online-players-title {
    margin: 0;
    color: var(--text-2);
    font: 500 12px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-align: center;
    text-transform: uppercase;
  }

  .online-players-list {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .online-players-item {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--text-faint);
    font: 500 11px/1.2 var(--font-text);
    white-space: nowrap;
  }

  .online-players-item.is-online {
    color: var(--text-2);
  }

  .online-players-item.is-self {
    color: var(--cyan-text);
  }

  .online-players-status {
    width: 7px;
    height: 7px;
    flex: 0 0 7px;
    border-radius: 50%;
    background: var(--line);
  }

  /* Read by screen readers only: the dot alone is not announced */
  .online-players-status-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .online-players-item.is-online .online-players-status {
    background: var(--cyan);
    box-shadow: 0 0 8px color-mix(in srgb, var(--cyan) 60%, transparent);
  }
</style>
