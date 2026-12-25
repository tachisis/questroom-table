<script lang="ts">
  // Centre of the table before a scene starts. The master picks a ready scene and starts it.
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { gameTable } from '../../stores/game-table.svelte.ts'
  import { presence } from '../../stores/presence.svelte.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import CornerFrame from '../../ui/CornerFrame.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import OnlinePlayers from '../../ui/OnlinePlayers.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SceneStartDialog, {
    askBeforeSceneStart,
    MAP_LEFT_HIDDEN,
    type SceneStartQuestion,
  } from './SceneStartDialog.svelte'
  import { formatSceneDate, formatSceneMeta } from './format.ts'

  interface Props {
    isMaster: boolean
    profileId: ProfileId
  }

  let { isMaster, profileId }: Props = $props()

  const RECENT_COUNT = 3
  let pickedSceneId = $state<string | null>(null)
  let showAll = $state(false)
  let starting = $state(false)
  let question = $state.raw<SceneStartQuestion | null>(null)

  const scenes = $derived(gameTable.readyScenes)
  const shownScenes = $derived(showAll ? scenes : scenes.slice(0, RECENT_COUNT))
  const picked = $derived(scenes.find((item) => item.scene.id === pickedSceneId))

  async function startPickedScene() {
    if (!picked || starting) return
    starting = true
    try {
      question = await askBeforeSceneStart(picked.scene.id)
      if (!question) await startScene(picked.scene.id)
    } catch (error) {
      gameTable.reportError(error)
    } finally {
      starting = false
    }
  }

  async function startScene(sceneId: string) {
    const started = await gameTable.startScene(sceneId)
    if (started) pickedSceneId = null
    return started
  }

  function reportHiddenMap(error: unknown) {
    console.error(error)
    gameTable.showMessage(MAP_LEFT_HIDDEN)
  }
</script>

<div class="waiting-view table-scroll" data-testid="waiting-view">
  <div class="waiting-box" class:is-master={isMaster}>
    <CornerFrame tone="cyan" size={14} thickness={2} glow={0} />
    <FieldLabel as="p" tone="info"><span>Ожидание</span></FieldLabel>
    <h3 class="waiting-title">{isMaster ? 'Выбери сцену' : 'Сцена скоро начнётся'}</h3>
    <p class="waiting-text">
      {isMaster
        ? 'Запусти сохранённую сцену: карта, фото и текст появятся у всех.'
        : 'Мастер готовит сцену. Карта, фотографии и текст сцены появятся здесь.'}
    </p>

    {#if isMaster}
      <div class="waiting-scenes" role="radiogroup" aria-label="Готовые сцены" data-testid="ready-scenes">
        <FieldLabel as="p">
          <span>
            {showAll ? 'Все сцены' : 'Последние сцены'} ·
            <b>{showAll ? scenes.length : `${Math.min(RECENT_COUNT, scenes.length)} из ${scenes.length}`}</b>
          </span>
          <span>новые сверху</span>
        </FieldLabel>
        {#if gameTable.readyScenesLoaded && scenes.length === 0}
          <p class="waiting-empty">Готовых сцен нет. Подготовь сцену в редакторе.</p>
        {:else}
          <div class="waiting-scene-list" class:is-all={showAll}>
            {#each shownScenes as item (item.scene.id)}
              {@const selected = item.scene.id === pickedSceneId}
              <button
                type="button"
                role="radio"
                class="waiting-scene"
                class:is-selected={selected}
                aria-checked={selected}
                data-testid="ready-scene"
                data-npc-count={item.npcCount}
                data-scene-id={item.scene.id}
                onclick={() => (pickedSceneId = item.scene.id)}
              >
                <i class="waiting-scene-radio" aria-hidden="true"></i>
                <span class="waiting-scene-text">
                  <b>{item.scene.title}</b>
                  <span>{formatSceneMeta(item.locationTitle, item.mapCount, item.photoCount, item.npcCount)}</span>
                </span>
                <span class="waiting-scene-date">{formatSceneDate(item.scene.created_at)}</span>
              </button>
            {/each}
          </div>
          {#if scenes.length > RECENT_COUNT}
            <button
              type="button"
              class="waiting-more"
              aria-expanded={showAll}
              onclick={() => (showAll = !showAll)}
              data-testid="ready-scenes-toggle"
            >
              {showAll ? 'Свернуть' : `Показать все · ${scenes.length}`}
              <span class="waiting-more-chevron" class:is-up={showAll}><Icon name="chevron" /></span>
            </button>
          {/if}
        {/if}
      </div>
      <div class="waiting-actions">
        <PrimaryButton disabled={!picked || starting} onclick={startPickedScene} data-testid="start-scene-button">
          <Icon name="play" filled />
          <span>{starting ? 'Запускаем…' : 'Запустить сцену'}</span>
        </PrimaryButton>
        <SecondaryButton href="#/scene-editor">
          <Icon name="sliders" />
          Редактор сцен
        </SecondaryButton>
      </div>
    {/if}

    <div class="waiting-seats">
      <OnlinePlayers online={presence.online} {profileId} participants={profiles.participants} />
    </div>
  </div>
</div>

{#if question}
  {@const { sceneId, parts } = question}
  <SceneStartDialog
    {parts}
    onstart={() => startScene(sceneId)}
    onmapfailed={reportHiddenMap}
    onclose={() => (question = null)}
  />
{/if}

<style>
  .waiting-view {
    position: relative;
    min-height: 0;
    flex: 1;
    display: grid;
    place-items: safe center;
    background: radial-gradient(
      60% 70% at 50% 45%,
      color-mix(in srgb, var(--cyan) 6%, var(--bg)),
      color-mix(in srgb, var(--cyan) 3%, var(--bg)) 70%,
      var(--bg)
    );
    box-shadow:
      inset 0 0 0 1px color-mix(in srgb, var(--cyan) 25%, transparent),
      0 30px 80px var(--shadow-depth);
  }

  .waiting-box {
    position: relative;
    width: min(440px, 86%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    margin: 16px 0;
    padding: 28px 32px;
    text-align: center;
  }

  .waiting-box.is-master {
    width: min(480px, 90%);
    gap: 8px;
    padding: 16px 28px;
  }

  .waiting-title {
    margin: 0;
    color: var(--text-title);
    font: 500 22px/1.2 var(--font-display);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .waiting-text {
    max-width: 340px;
    margin: 0;
    color: var(--text-2);
    font: 400 14px/1.45 var(--font-text);
    text-wrap: pretty;
  }

  .waiting-scenes {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 4px;
    text-align: left;

    > :global(.field-label) {
      margin-bottom: 4px;
    }
  }

  .waiting-empty {
    margin: 0;
    padding: 12px;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
  }

  .waiting-scene-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .waiting-scene-list.is-all {
    max-height: 164px;
    overflow-y: auto;
    padding-right: 4px;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;
  }

  .waiting-scene {
    width: 100%;
    min-height: 44px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 12px;
    border: 0;
    background: var(--surface-input);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--text-2);
    cursor: pointer;
    text-align: left;
    transition:
      box-shadow 0.2s,
      background 0.2s;
  }

  .waiting-scene:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .waiting-scene.is-selected {
    background: var(--surface-selected);
    box-shadow:
      inset 0 0 0 1px var(--red),
      0 0 14px color-mix(in srgb, var(--red-glow) 40%, transparent);
    color: var(--text-strong);

    .waiting-scene-radio {
      background: var(--red);
      box-shadow:
        inset 0 0 0 1px var(--red),
        inset 0 0 0 4px color-mix(in srgb, var(--red-deep) 30%, var(--bg));
    }

    .waiting-scene-text span {
      color: var(--text-2);
    }
  }

  .waiting-scene-radio {
    width: 14px;
    height: 14px;
    flex: none;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--text-muted);
  }

  .waiting-scene-text {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;

    b {
      overflow: hidden;
      color: var(--text-title);
      font: 500 15px/1.2 var(--font-display);
      letter-spacing: 0.06em;
      text-overflow: ellipsis;
      text-transform: uppercase;
      white-space: nowrap;
    }

    span {
      color: var(--text-muted);
      font: 400 12px/1.3 var(--font-text);
    }
  }

  .waiting-scene-date {
    flex: none;
    align-self: flex-start;
    margin-top: 2px;
    color: var(--text-muted);
    font: 500 11px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .waiting-more {
    height: 32px;
    display: flex;
    align-self: center;
    align-items: center;
    gap: 6px;
    margin-top: 2px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: var(--cyan-text);
    cursor: pointer;
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;

    :global(.icon) {
      width: 14px;
      height: 14px;
      stroke-width: 2;
    }
  }

  .waiting-more-chevron {
    display: flex;
    transition: transform 0.2s;
  }

  .waiting-more-chevron.is-up {
    transform: rotate(180deg);
  }

  .waiting-more:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: 2px;
  }

  .waiting-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-top: 8px;
  }

  .waiting-seats {
    margin-top: 8px;
  }

  @media (hover: hover) {
    .waiting-scene:hover:not(.is-selected) {
      box-shadow:
        inset 0 0 0 1px var(--cyan),
        0 0 14px color-mix(in srgb, var(--cyan) 25%, transparent);
    }

    .waiting-more:hover {
      color: var(--text-strong);
    }
  }
</style>
