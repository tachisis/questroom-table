<!--
@component
A heading «Глазами игрока» and a button for every player: each opens the site as that player sees it in a new tab.

**Use for:** the places of the master where a scene is prepared or played (TableMasterPanel, SceneEditorSummary).

**Not for:** choosing players for something (PlayerPicker); one player on their own card (IconButton with `glasses`).
-->

<script lang="ts">
  import type { Profile, ProfileId } from '../repositories/profiles.ts'
  import FieldLabel from '../ui/FieldLabel.svelte'
  import Icon from '../ui/Icon.svelte'
  import SecondaryButton from '../ui/SecondaryButton.svelte'

  interface Props {
    players: Pick<Profile, 'id' | 'name'>[]
    /** The tooltip of the buttons: what will be seen */
    hint?: string
    onselect: (id: ProfileId) => void
  }

  let { players, hint = 'Открыть в новой вкладке, только просмотр', onselect }: Props = $props()
</script>

<section class="view-as-picker" data-testid="view-as-picker">
  <FieldLabel as="p"><span>Глазами игрока</span></FieldLabel>
  <div class="view-as-picker-players" role="group" aria-label="Открыть сайт глазами игрока">
    {#each players as player (player.id)}
      <SecondaryButton
        title={hint}
        data-testid="view-as-player"
        data-profile-id={player.id}
        onclick={() => onselect(player.id)}
      >
        <Icon name="glasses" />{player.name}
      </SecondaryButton>
    {/each}
  </div>
</section>

<style>
  .view-as-picker {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .view-as-picker-players {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
