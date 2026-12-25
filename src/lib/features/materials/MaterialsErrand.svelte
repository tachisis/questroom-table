<script lang="ts">
  // The master came from a scene in the editor for its location: the way back, on every tab (docs/scene-editor.md)
  import { router } from '../../router/router.svelte.ts'
  import Icon from '../../ui/Icon.svelte'
  import NoticeBox from '../../ui/NoticeBox.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import { isWindowTooSmall } from '../../viewport/viewport.svelte.ts'
  import { editorPlace } from '../scene-editor/editor-place.svelte.ts'

  const errand = $derived(editorPlace.errand)
  const text = $derived.by(() => {
    if (!errand) return ''
    const scene = errand.sceneTitle ? `Сцена «${errand.sceneTitle}»` : 'Новая сцена'
    if (!errand.location) return `${scene} ждёт в редакторе.`
    return errand.isLive
      ? `Локация сохранена. ${scene} идёт на столе, поэтому локацию в ней выбери сам.`
      : `Локация сохранена и встанет в сцену, когда вернёшься. Карты и фото можно добавить сейчас.`
  })
</script>

<!-- The editor is for a big window, and so is the way back to it -->
{#if errand && !isWindowTooSmall()}
  <div class="materials-errand">
    <NoticeBox tone="info" role="status" data-testid="materials-errand" data-has-location={!!errand.location}>
      {text}
      {#snippet actions()}
        <SecondaryButton data-testid="materials-back-to-scene" onclick={() => router.navigateTo('scene-editor')}>
          <Icon name="left" />Вернуться к сцене
        </SecondaryButton>
      {/snippet}
    </NoticeBox>
  </div>
{/if}
