<script lang="ts">
  // «Находки» on a smartphone: what the character has, what they were shown, and an opened handout in full screen
  // (docs/finds.md, section 9)
  import type { Handout } from '../../repositories/handouts.ts'
  import type { ProfileId } from '../../repositories/profiles.ts'
  import { handouts } from '../../stores/handouts.svelte.ts'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import HandoutContent from '../handouts/HandoutContent.svelte'
  import HandoutOwnerActions from '../handouts/HandoutOwnerActions.svelte'
  import MaterialsImageViewer from '../materials/MaterialsImageViewer.svelte'
  import MaterialsListState from '../materials/MaterialsListState.svelte'
  import { activeOnly, describeViewers, playerTag } from '../materials/recipients.ts'
  import PhoneHeader from '../phone/PhoneHeader.svelte'
  import type { TableAssetUrls } from '../table/table-assets.svelte.ts'

  interface Props {
    profileId: ProfileId
    assets: TableAssetUrls
    // The view keeps both: they are steps of the system «Back»
    openId: string | null
    zoomed: boolean
  }
  let { profileId, assets, openId = $bindable(), zoomed = $bindable() }: Props = $props()
  const uid = $props.id()

  const current = $derived(handouts.find(openId))
  const imageUrl = $derived(current ? assets.url('handout-images', current.imagePath) : null)
  const tag = $derived(current ? playerTag(current, profileId) : '')
  const own = $derived(
    (handouts.data ?? [])
      .filter(({ owner }) => owner === profileId)
      .sort((a, b) => (b.ownedAt ?? '').localeCompare(a.ownedAt ?? '')),
  )
  const shown = $derived((handouts.data ?? []).filter(({ owner }) => owner !== profileId))
  const blocks = $derived(
    [
      { id: 'things', title: 'Вещи', items: own },
      { id: 'shown', title: 'Показали тебе', items: shown },
    ].filter(({ items }) => items.length),
  )

  // Under the name in the list: whom the player shows it to, or who shows it to them
  function noteOf(handout: Handout) {
    if (handout.owner !== profileId) return playerTag(handout, profileId)
    return activeOnly(handout.viewers).length ? describeViewers(handout) : ''
  }

  // The master has closed it, its owner no longer shows it, or it has just been passed on
  $effect(() => {
    if (openId && handouts.data && !current) openId = null
  })
  $effect(() => {
    if (!current?.imagePath) zoomed = false
  })
  $effect(() => {
    if (current) handouts.markSeen(current)
  })
</script>

{#if current}
  <!-- Its own header for each: the focus goes to the title of the screen -->
  {#key current.id}
    <PhoneHeader title={current.title} back={{ label: 'К списку находок', onclick: () => (openId = null) }} />
    <article class="compact-handout" data-testid="compact-handout" data-handout-id={current.id}>
      {#if tag}<FieldLabel as="p" tone="info" data-testid="compact-handout-tag">{tag}</FieldLabel>{/if}
      <HandoutContent handout={current} {imageUrl} onzoom={() => (zoomed = true)} />
      {#if current.owner === profileId}<HandoutOwnerActions handout={current} isMaster={false} />{/if}
    </article>
  {/key}
{:else}
  <PhoneHeader title="Находки" />
  <div class="compact-handouts-list" data-testid="compact-handouts" data-loaded={handouts.data !== null}>
    <MaterialsListState
      loadingText="Загружаем находки…"
      errorTitle="Находки не загрузились"
      emptyTitle="Здесь появится то, что ты найдёшь"
      loaded={handouts.data !== null}
      failed={handouts.failed}
      empty={!blocks.length}
      onretry={handouts.retry}
    >
      {#each blocks as block (block.id)}
        <section aria-labelledby="{uid}-{block.id}" data-testid="compact-handouts-block" data-block={block.id}>
          <FieldLabel as="h3" id="{uid}-{block.id}">{block.title}</FieldLabel>
          <ul>
            {#each block.items as handout (handout.id)}
              {@const url = assets.url('handout-images', handout.imagePath)}
              {@const note = noteOf(handout)}
              <li>
                <button
                  type="button"
                  class="compact-handouts-row"
                  data-testid="compact-handouts-row"
                  data-handout-id={handout.id}
                  onclick={() => (openId = handout.id)}
                >
                  <span class="compact-handouts-picture">
                    {#if url}<img src={url} alt="" />{:else}<Icon name="document" />{/if}
                  </span>
                  <span class="compact-handouts-text">
                    <b>{handout.title}</b>
                    {#if note}<span data-testid="compact-handouts-note">{note}</span>{/if}
                  </span>
                  {#if handouts.fresh.includes(handout)}
                    <span class="compact-handouts-new" data-testid="compact-handouts-new">Новое</span>
                  {/if}
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </MaterialsListState>
  </div>
{/if}

{#if zoomed && current?.imagePath}
  <MaterialsImageViewer
    title="Находки"
    images={[{ key: current.id, url: imageUrl, caption: current.title, note: current.caption }]}
    current={current.id}
    onclose={() => (zoomed = false)}
  />
{/if}

<style>
  .compact-handout,
  .compact-handouts-list {
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden auto;
    scrollbar-color: var(--line) transparent;
    scrollbar-width: thin;

    > :global(:not(.materials-state)) {
      flex: none;
    }
  }

  .compact-handout {
    gap: 16px;
    padding: 16px 14px;
  }

  .compact-handouts-list {
    > :global(.status-message) {
      padding: 14px;
    }

    section > :global(.field-label) {
      padding: 16px 14px 8px;
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
  }

  .compact-handouts-row {
    width: 100%;
    min-height: 72px;
    display: grid;
    align-items: center;
    gap: 12px;
    grid-template-columns: 56px minmax(0, 1fr) auto;
    padding: 8px 14px;
    border: 0;
    border-bottom: 1px solid var(--phone-line);
    background: none;
    color: var(--text-title);
    cursor: pointer;
    text-align: left;
  }

  .compact-handouts-row:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }

  .compact-handouts-picture {
    width: 56px;
    height: 56px;
    display: grid;
    overflow: hidden;
    border-radius: var(--radius-s);
    background: var(--surface-tile);
    color: var(--cyan-text);
    place-items: center;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    :global(.icon) {
      width: 22px;
      height: 22px;
    }
  }

  .compact-handouts-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--text-muted);
    font: 400 13px/1.35 var(--font-text);
    overflow-wrap: anywhere;

    b {
      color: var(--text-title);
      font-size: 15px;
      font-weight: 500;
    }
  }

  .compact-handouts-new {
    padding: 5px 7px;
    background: var(--cyan);
    color: var(--bg);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  @media (hover: hover) {
    .compact-handouts-row:hover {
      background: var(--phone-chrome);
    }
  }
</style>
