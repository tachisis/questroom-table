<!--
@component
«За столом · K из N»: every participant as a pill with a Presence dot, in the order of the list.

**Use for:** showing who is online.

**Not for:** choosing players (PlayerPicker); tags of characters (PillList).
-->

<script lang="ts">
  interface Props {
    online: string[]
    profileId?: string | null
    participants: { id: string; name: string }[]
  }

  let { online, profileId = null, participants }: Props = $props()
  const onlineCount = $derived(online.length)
</script>

<section class="online-players" aria-labelledby="online-players-title" data-testid="online-players">
  <h3 id="online-players-title" class="online-players-title" data-testid="online-players-title">
    За столом · <b>{onlineCount} из {participants.length}</b>
  </h3>
  <ul class="online-players-list">
    {#each participants as participant (participant.id)}
      {@const isOnline = online.includes(participant.id)}
      <li
        class="online-players-item"
        class:is-online={isOnline}
        class:is-offline={!isOnline}
        class:is-self={profileId === participant.id}
        class:is-master={participant.id === 'master'}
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
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .online-players-title {
    margin: 0;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    b {
      color: var(--cyan-text);
      font-weight: 500;
    }
  }

  .online-players-list {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .online-players-item {
    height: 24px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 9px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--surface-disabled) 80%, transparent);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    font: 500 12px/1 var(--font-text);
    white-space: nowrap;
  }

  .online-players-status {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: 50%;
    background: var(--cyan);
    box-shadow: 0 0 6px var(--cyan);
  }

  .online-players-item.is-master {
    color: var(--text-master);

    .online-players-status {
      background: var(--red);
      box-shadow: 0 0 6px var(--red);
    }
  }

  .online-players-item.is-self {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 50%, transparent);
    color: var(--cyan-text);
  }

  .online-players-item.is-offline {
    background: transparent;
    color: var(--text-faint);

    .online-players-status {
      background: var(--line);
      box-shadow: none;
    }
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
</style>
