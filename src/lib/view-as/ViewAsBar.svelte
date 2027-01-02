<!--
@component
The bar over the whole site in a tab «Глазами игрока»: whose eyes these are, that nothing can be changed, another player and «Закрыть».

**Use for:** only App, in a tab of docs/view-as-player.md.

**Not for:** other notices over a section (ConnectionStrip, NoticeBox).
-->

<script lang="ts">
  import type { Profile, ProfileId } from '../repositories/profiles.ts'
  import Icon from '../ui/Icon.svelte'
  import SecondaryButton from '../ui/SecondaryButton.svelte'
  import SelectField from '../ui/SelectField.svelte'

  interface Props {
    players: Pick<Profile, 'id' | 'name'>[]
    /** Whose eyes these are */
    playerId: ProfileId
    /** On the table stands a scene of the editor, not the one everybody sees */
    isPreview?: boolean
    onselect: (id: ProfileId) => void
    onclose: () => void
  }

  let { players, playerId, isPreview = false, onselect, onclose }: Props = $props()
</script>

<section class="view-as-bar" aria-label="Просмотр глазами игрока" data-testid="view-as-bar" data-profile-id={playerId}>
  <span class="view-as-bar-icon"><Icon name="glasses" /></span>
  <label for="view-as-player">Глазами игрока</label>
  <span class="view-as-bar-player">
    <SelectField
      id="view-as-player"
      size="small"
      value={playerId}
      onchange={(event) => onselect(event.currentTarget.value)}
      data-testid="view-as-select"
    >
      {#each players as player (player.id)}
        <option value={player.id}>{player.name}</option>
      {/each}
    </SelectField>
  </span>
  {#if isPreview}<span class="view-as-bar-scene" data-testid="view-as-scene">сцена из редактора ·</span>{/if}
  <span class="view-as-bar-note">только просмотр</span>
  <span class="view-as-bar-close">
    <SecondaryButton data-testid="view-as-close" onclick={onclose}>Закрыть</SecondaryButton>
  </span>
</section>

<style>
  /* Everything of the page moves down by it: see .app and the layouts of the smartphone */
  :global(html:has(.view-as-bar)) {
    --view-as-height: 44px;
  }

  .view-as-bar {
    position: fixed;
    z-index: 20;
    inset: 0 0 auto;
    box-sizing: border-box;
    height: var(--view-as-height);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 0 16px;
    border-bottom: 1px solid var(--cyan);
    background: linear-gradient(0deg, color-mix(in srgb, var(--cyan) 16%, transparent) 0 100%), var(--bg);
    color: var(--text-strong);
    font: 500 13px/1.2 var(--font-text);
    white-space: nowrap;
  }

  .view-as-bar-icon {
    display: flex;
    color: var(--cyan-text);

    :global(.icon) {
      width: 18px;
      height: 18px;
    }
  }

  .view-as-bar-player {
    min-width: 0;
    width: 160px;
  }

  .view-as-bar-scene,
  .view-as-bar-note {
    color: var(--cyan-text);
  }

  .view-as-bar-close {
    position: absolute;
    right: 16px;
  }

  /* A smartphone: the name takes what is left */
  @media (width < 720px) {
    .view-as-bar {
      justify-content: flex-start;
      gap: 8px;
      padding: 0 8px;
      font-size: 12px;

      > label,
      > .view-as-bar-note {
        width: min-content;
        white-space: normal;
      }
    }

    .view-as-bar-icon,
    .view-as-bar-scene {
      display: none;
    }

    .view-as-bar-player {
      flex: 1;
    }

    .view-as-bar-close {
      position: static;
    }
  }
</style>
