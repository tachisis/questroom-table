<script lang="ts">
  // Asked once for all chosen files, before they are uploaded: the photos of this scene or of its location
  import OverlayDialog from '../../ui/OverlayDialog.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import type { PhotoSource } from '../../repositories/game-table.ts'

  interface Props {
    count: number
    locationTitle: string
    onchoose: (source: PhotoSource) => void
    onclose: () => void
  }
  let { count, locationTitle, onchoose, onclose }: Props = $props()
</script>

<OverlayDialog
  title={count > 1 ? `Куда добавить фото: ${count}` : 'Куда добавить фото'}
  width={480}
  testId="photo-target"
  {onclose}
>
  <div class="photo-target-choice">
    <SecondaryButton wide data-testid="photo-target-scene" onclick={() => onchoose('scene')}>
      Только для этой сцены
    </SecondaryButton>
    <StatusMessage>Игроки увидят сразу.</StatusMessage>
  </div>
  <div class="photo-target-choice">
    <SecondaryButton wide data-testid="photo-target-location" onclick={() => onchoose('location')}>
      Для локации, будет во всех её сценах
    </SecondaryButton>
    <StatusMessage>
      Останется в локации «{locationTitle}». Игроки не увидят, пока ты не откроешь.
    </StatusMessage>
  </div>
</OverlayDialog>

<style>
  .photo-target-choice {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
</style>
