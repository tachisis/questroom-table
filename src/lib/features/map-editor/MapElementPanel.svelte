<script lang="ts">
  // What can be changed in the chosen element
  import { tick } from 'svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import TabButton from '../../ui/TabButton.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import {
    canHaveCaption,
    CELL,
    hasBox,
    hasPoints,
    isRound,
    MAP_HEIGHT,
    MAP_WIDTH,
    MAX_LABEL_LENGTH,
    stepOf,
    type MapElement,
  } from './drawing.ts'

  interface Props {
    element: MapElement
    // key: changes with the same one in a row are undone together
    onchange: (element: MapElement, key?: string) => void
    oncopy: () => void
    onfront: () => void
    ondelete: () => void
    // The label was left without a text
    onempty: () => void
  }
  let { element, onchange, oncopy, onfront, ondelete, onempty }: Props = $props()

  let labelField = $state<HTMLTextAreaElement>()

  // Called for a label that has just been put on the map
  export async function editLabel() {
    await tick()
    labelField?.select()
  }

  // Walls at an angle give a door a width with a long tail
  const inCells = (value: number) => String(Math.round((value / CELL) * 100) / 100).replace('.', ',')

  // A size in cells; anything but a number leaves the element as it is
  function resize(side: 'width' | 'height', text: string) {
    if (!hasBox(element) && element.type !== 'door') return
    const step = stepOf(element.type)
    const cells = Number(text.replace(',', '.'))
    if (!text.trim() || !Number.isFinite(cells)) return
    const limit = side === 'width' ? MAP_WIDTH : MAP_HEIGHT
    const size = Math.min(limit, Math.max(step, Math.round((cells * CELL) / step) * step))
    if (element.type === 'door') return onchange({ ...element, width: size })
    if (isRound(element)) return onchange({ ...element, width: size, height: size })
    // The left top corner of a room stays on the grid
    const shift = element.type === 'room' ? (size - element[side]) / 2 : 0
    const middle = side === 'width' ? { x: element.x + shift } : { y: element.y + shift }
    onchange({ ...element, ...middle, [side]: size })
  }
</script>

{#snippet choice<T extends string | boolean>(
  label: string,
  name: string,
  value: T,
  options: [T, string][],
  pick: (value: T) => void,
)}
  <div class="map-element-panel-field" role="group" aria-label={label}>
    <FieldLabel as="p">{label}</FieldLabel>
    <div class="map-element-panel-row">
      {#each options as [option, text] (text)}
        <TabButton
          selected={option === value}
          aria-pressed={option === value}
          data-testid="map-editor-{name}"
          data-value={String(option)}
          onclick={() => pick(option)}
        >
          {text}
        </TabButton>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet size(label: string, side: 'width' | 'height', value: number)}
  <label class="map-element-panel-field">
    <FieldLabel>{label}</FieldLabel>
    <TextInput
      size="small"
      inputmode="decimal"
      data-testid="map-editor-{side}"
      value={inCells(value)}
      onkeydown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      onblur={(event) => {
        const input = event.currentTarget
        if (input.value !== inCells(value)) resize(side, input.value)
        // A refused or rounded value: the field shows what the element has
        void tick().then(() => {
          // Another element has fields of its own
          if (input.isConnected) input.value = inCells(value)
        })
      }}
    />
  </label>
{/snippet}

<div class="map-element-panel" data-testid="map-editor-panel" data-element-type={element.type}>
  {#if element.type === 'room'}
    {@render choice(
      'Пол',
      'floor',
      element.floor,
      [
        ['light', 'Светлый'],
        ['dark', 'Тёмный'],
      ],
      (floor) => onchange({ ...element, floor }),
    )}
  {:else if element.type === 'door'}
    {@render choice(
      'Дверь',
      'door-open',
      element.open,
      [
        [false, 'Закрыта'],
        [true, 'Открыта'],
      ],
      (open) => onchange({ ...element, open }),
    )}
    {@render size('Ширина, клеток', 'width', element.width)}
  {:else if element.type === 'road'}
    {@render choice(
      'Ширина',
      'road-size',
      element.size,
      [
        ['narrow', 'Узкая'],
        ['medium', 'Средняя'],
        ['wide', 'Широкая'],
      ],
      (size) => onchange({ ...element, size }),
    )}
  {:else if element.type === 'area'}
    {@render choice(
      'Что это',
      'surface',
      element.surface,
      [
        ['green', 'Зелень'],
        ['water', 'Вода'],
        ['paved', 'Покрытие'],
      ],
      (surface) => onchange({ ...element, surface }),
    )}
    {@render choice(
      'Края',
      'smooth',
      element.smooth,
      [
        [true, 'Плавные'],
        [false, 'Прямые'],
      ],
      (smooth) => onchange({ ...element, smooth }),
    )}
  {:else if canHaveCaption(element)}
    <label class="map-element-panel-field">
      <FieldLabel>Подпись</FieldLabel>
      <TextArea
        data-testid="map-editor-caption"
        maxlength={MAX_LABEL_LENGTH}
        value={element.text}
        oninput={(event) => onchange({ ...element, text: event.currentTarget.value }, `text:${element.id}`)}
      />
    </label>
  {:else if element.type === 'label'}
    <label class="map-element-panel-field">
      <FieldLabel>Текст</FieldLabel>
      <TextArea
        bind:element={labelField}
        data-testid="map-editor-text"
        maxlength={MAX_LABEL_LENGTH}
        value={element.text}
        oninput={(event) => onchange({ ...element, text: event.currentTarget.value }, `text:${element.id}`)}
        onblur={(event) => {
          // An empty label cannot be seen or pressed. When the whole page loses the focus, the field keeps it.
          if (!event.currentTarget.value.trim() && document.activeElement !== event.currentTarget) onempty()
        }}
      />
    </label>
    {@render choice(
      'Размер',
      'label-size',
      element.size,
      [
        ['small', 'Мелкий'],
        ['medium', 'Обычный'],
        ['large', 'Крупный'],
      ],
      (size) => onchange({ ...element, size }),
    )}
  {/if}

  {#if hasBox(element)}
    <div class="map-element-panel-sizes">
      {#if isRound(element)}
        {@render size('Размер, клеток', 'width', element.width)}
      {:else}
        {@render size('Ширина, клеток', 'width', element.width)}
        {@render size('Высота, клеток', 'height', element.height)}
      {/if}
    </div>
  {/if}

  <div class="map-element-panel-row">
    {#if element.type === 'object' && !isRound(element)}
      <SecondaryButton
        data-testid="map-editor-rotate"
        onclick={() => onchange({ ...element, angle: (element.angle + 45) % 360 })}
      >
        Повернуть
      </SecondaryButton>
    {/if}
    {#if element.type !== 'door'}
      <SecondaryButton data-testid="map-editor-copy" onclick={oncopy}>Копия</SecondaryButton>
      <SecondaryButton data-testid="map-editor-front" title="Поверх остальных такого же вида" onclick={onfront}>
        Наверх
      </SecondaryButton>
    {/if}
    <SecondaryButton tone="danger" data-testid="map-editor-delete" onclick={ondelete}>Удалить</SecondaryButton>
  </div>

  <p class="map-element-panel-hint">
    {#if hasPoints(element)}
      Точки можно тянуть. Маленькая точка посередине добавляет изгиб. Чтобы убрать точку, наведи её на соседнюю.
    {:else if element.type === 'door'}
      Тяни за квадраты по краям, чтобы изменить ширину. Дверь двигается вдоль стен и переходит на соседнюю.
    {:else if hasBox(element)}
      Тяни за квадраты, чтобы изменить размер, и за саму фигуру, чтобы передвинуть.
    {:else}
      Enter начинает новую строку. Подпись можно перетащить.
    {/if}
  </p>
</div>

<style>
  .map-element-panel {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .map-element-panel-field {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .map-element-panel-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .map-element-panel-sizes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: end;
    gap: 8px;
  }

  .map-element-panel-hint {
    margin: 0;
    color: var(--text-muted);
    font: 400 13px/1.45 var(--font-text);
  }
</style>
