<script lang="ts">
  // Asked once for all chosen files, before they are uploaded: the photos of this scene or of its location
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { PhotoShow, PhotoSource } from '../../repositories/game-table.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { outsidersWarning } from './scene-players.ts'

  interface Props {
    count: number
    locationTitle: string
    // Those who know the location but do not play in the scene
    outsiders: ProfileId[]
    onchoose: (source: PhotoSource, show: PhotoShow) => void
    onclose: () => void
  }
  let { count, locationTitle, outsiders, onchoose, onclose }: Props = $props()
  // The scene is chosen at first: fewer people see it that way
  let source = $state<PhotoSource>('scene')
  let show = $state<PhotoShow>('open')

  const shows: { value: PhotoShow; label: string }[] = $derived([
    { value: 'open', label: count > 1 ? 'Открыть первое для всех на столе' : 'Открыть для всех на столе' },
    { value: 'feed', label: 'Показать только в ленте «Фото»' },
    { value: 'hidden', label: 'Скрыть от всех' },
  ])
</script>

<OverlayDialog
  title={count > 1 ? `Добавить фото: ${count}` : 'Добавить фото'}
  width={440}
  testId="photo-target"
  {onclose}
>
  <div class="photo-target-group" role="radiogroup" aria-label="Куда добавить">
    <FieldLabel as="p">Куда добавить</FieldLabel>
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
    {#if source === 'location' && show !== 'hidden' && outsiders.length}
      <div class="photo-target-warning">
        <StatusMessage tone="info" icon="info" data-testid="photo-target-outsiders">
          {outsidersWarning(outsiders)}
        </StatusMessage>
      </div>
    {/if}
  </div>
  <div class="photo-target-group" role="radiogroup" aria-label="Что увидят игроки">
    <FieldLabel as="p">Что увидят игроки</FieldLabel>
    {#each shows as option (option.value)}
      <CheckboxField
        name="photo-target-show"
        checked={show === option.value}
        onchange={() => (show = option.value)}
        data-testid="photo-target-show-{option.value}"
      >
        {option.label}
      </CheckboxField>
    {/each}
  </div>
  <PrimaryButton wide data-testid="photo-target-submit" onclick={() => onchoose(source, show)}>Добавить</PrimaryButton>
</OverlayDialog>

<style>
  .photo-target-group {
    display: flex;
    flex-direction: column;
    gap: 4px;

    :global(.field-label) {
      margin-bottom: 4px;
    }
  }

  /* under the text of its row, past the box */
  .photo-target-warning {
    padding: 0 8px 0 38px;
  }
</style>
