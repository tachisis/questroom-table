<script lang="ts">
  // Asked once for all chosen files, before they are uploaded: the photos of this scene or of its location
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { PhotoSource } from '../../repositories/game-table.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { outsidersWarning } from './scene-players.ts'

  interface Props {
    count: number
    locationTitle: string
    // Those who know the location but do not play in the scene
    outsiders: ProfileId[]
    onchoose: (source: PhotoSource, showFirst: boolean) => void
    onclose: () => void
  }
  let { count, locationTitle, outsiders, onchoose, onclose }: Props = $props()
  // The scene is chosen at first: fewer people see it that way
  let source = $state<PhotoSource>('scene')
  let showFirst = $state(true)
</script>

<OverlayDialog
  title={count > 1 ? `Добавить фото: ${count}` : 'Добавить фото'}
  width={440}
  testId="photo-target"
  {onclose}
>
  <div class="photo-target-places" role="radiogroup" aria-label="Куда добавить">
    <CheckboxField
      name="photo-target"
      checked={source === 'scene'}
      onchange={() => (source = 'scene')}
      data-testid="photo-target-scene"
    >
      Только в эту сцену
    </CheckboxField>
    <CheckboxField
      name="photo-target"
      checked={source === 'location'}
      onchange={() => (source = 'location')}
      data-testid="photo-target-location"
    >
      В локацию «{locationTitle}», для всех её сцен
    </CheckboxField>
    {#if source === 'location' && outsiders.length}
      <div class="photo-target-warning">
        <StatusMessage tone="info" icon="info" data-testid="photo-target-outsiders">
          {outsidersWarning(outsiders)}
        </StatusMessage>
      </div>
    {/if}
  </div>
  <div class="photo-target-show">
    <CheckboxField bind:checked={showFirst} data-testid="photo-target-show">
      {count > 1 ? 'Сразу открыть первое фото у всех' : 'Сразу открыть фото у всех'}
    </CheckboxField>
  </div>
  <PrimaryButton wide data-testid="photo-target-submit" onclick={() => onchoose(source, showFirst)}>
    Добавить
  </PrimaryButton>
</OverlayDialog>

<style>
  .photo-target-places {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  /* under the text of its row, past the box */
  .photo-target-warning {
    padding: 0 8px 0 38px;
  }

  .photo-target-show {
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
</style>
