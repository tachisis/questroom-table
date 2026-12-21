<script lang="ts">
  import ImageUpload from '../../ui/ImageUpload.svelte'
  import SceneEditorIcon from './SceneEditorIcon.svelte'
  import type { NpcStats } from './types.ts'

  type StatKey = keyof NpcStats
  interface Props {
    title: string
    alias: string
    occupation: string
    masterNotes: string
    stats: NpcStats
    isPersisted: boolean
    usageLine: string
    titleError: boolean
    historySceneTitle: string
    portraitPreviewUrl: string | null
    portraitExists: boolean
    imageFile: File | null
    imageBusy: boolean
    imageError: string
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onStatChange: () => void
    onPortraitSelect: (file: File) => void
    onRemovePortrait: () => void
  }
  let {
    title = $bindable(''),
    alias = $bindable(''),
    occupation = $bindable(''),
    masterNotes = $bindable(''),
    stats = $bindable<NpcStats>(),
    isPersisted,
    usageLine,
    titleError,
    historySceneTitle,
    portraitPreviewUrl,
    portraitExists,
    imageFile = $bindable<File | null>(null),
    imageBusy,
    imageError,
    onFieldInput,
    onFieldBlur,
    onStatChange,
    onPortraitSelect,
    onRemovePortrait,
  }: Props = $props()

  const STATS: { key: StatKey; label: string }[] = [
    { key: 'sleep', label: 'Сон' },
    { key: 'hunger', label: 'Голод' },
    { key: 'physical', label: 'Физика' },
    { key: 'mental', label: 'Менталка' },
  ]
  const DOTS = Array.from({ length: 10 }, (_, index) => index + 1)
  const locked = $derived(!!historySceneTitle)

  function getStatTone(value: number) {
    if (value <= 3) return 'low'
    if (value <= 6) return 'mid'
    return 'high'
  }

  function setStat(key: StatKey, value: number) {
    if (locked || stats[key] === value) return
    stats = { ...stats, [key]: value }
    onStatChange()
  }
</script>

{#if locked}
  <p class="scene-editor-notice is-info" data-testid="scene-editor-history-lock">
    <SceneEditorIcon name="lock" />
    <span>
      Портрет, ФИО, кличка и показатели не правятся: NPC есть в завершённой сцене «{historySceneTitle}». Заметки править
      можно.
    </span>
  </p>
{/if}

<div class="scene-editor-block scene-editor-npc-form-top">
  <div class="scene-editor-npc-form-portrait">
    <ImageUpload
      label="Портрет NPC"
      helperText={isPersisted ? 'до 50 КБ · 64 × 84' : 'после сохранения NPC'}
      testId="scene-editor-npc-portrait-upload"
      imageSrc={portraitPreviewUrl}
      hasImage={portraitExists}
      imageAlt={title || alias ? `Портрет: ${title.trim() || alias.trim()}` : 'Портрет NPC'}
      aspectRatio="64 / 84"
      width="148px"
      bind:file={imageFile}
      disabled={!isPersisted || locked || imageBusy}
      isLoading={imageBusy}
      errorMessage={imageError}
      onFileSelect={onPortraitSelect}
      onRemove={onRemovePortrait}
    />
  </div>
  <div class="scene-editor-npc-form-fields">
    <label class="scene-editor-field">
      <span class="scene-editor-label"><span>ФИО</span><span>{usageLine}</span></span>
      <input
        class="scene-editor-input is-title"
        class:is-error={titleError}
        data-testid="scene-editor-title-input"
        bind:value={title}
        placeholder="ФИО NPC"
        disabled={locked}
        aria-invalid={titleError}
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <label class="scene-editor-field">
      <span class="scene-editor-label"><span>Кличка</span><span>нужно ФИО или кличка</span></span>
      <input
        class="scene-editor-input"
        class:is-error={titleError}
        data-testid="scene-editor-alias-input"
        bind:value={alias}
        placeholder="Если ФИО неизвестно"
        disabled={locked}
        aria-invalid={titleError}
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <label class="scene-editor-field">
      <span class="scene-editor-label"><span>Род занятий</span></span>
      <input
        class="scene-editor-input"
        data-testid="scene-editor-occupation-input"
        bind:value={occupation}
        placeholder="Например, смотритель"
        disabled={locked}
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <div class="scene-editor-field">
      <p class="scene-editor-label"><span>Начальные показатели</span><span>1–10 · по умолчанию 10</span></p>
      <div class="scene-editor-npc-form-stats" role="list">
        {#each STATS as stat (stat.key)}
          <div class="scene-editor-npc-form-stat" role="listitem">
            <span>{stat.label}</span>
            <div
              class="scene-editor-npc-form-dots"
              data-testid="scene-editor-stat-{stat.key}"
              data-value={stats[stat.key]}
              data-tone={getStatTone(stats[stat.key])}
              role="group"
              aria-label="{stat.label}: {stats[stat.key]} из 10"
            >
              {#each DOTS as dot (dot)}
                <button
                  class:is-filled={dot <= stats[stat.key]}
                  data-testid="scene-editor-stat-option"
                  data-value={dot}
                  type="button"
                  aria-label="{stat.label}: {dot}"
                  aria-pressed={dot === stats[stat.key]}
                  title="{dot} из 10"
                  disabled={locked}
                  onclick={() => setStat(stat.key, dot)}
                ></button>
              {/each}
            </div>
            <output>{stats[stat.key]}<i>&nbsp;/ 10</i></output>
          </div>
        {/each}
      </div>
    </div>
  </div>
</div>

<section class="scene-editor-block" aria-labelledby="scene-editor-npc-notes-title">
  <div class="scene-editor-block-heading">
    <h3 class="scene-editor-block-title" id="scene-editor-npc-notes-title">Заметки мастера</h3>
    <span class="scene-editor-label">
      <span class="scene-editor-private"><SceneEditorIcon name="lock" />видишь только ты</span>
    </span>
  </div>
  <label class="scene-editor-visually-hidden" for="scene-editor-npc-notes">Заметки мастера об NPC</label>
  <textarea
    class="scene-editor-notes is-tall"
    id="scene-editor-npc-notes"
    data-testid="scene-editor-notes-input"
    bind:value={masterNotes}
    rows="5"
    placeholder="Мотивы, что знает, когда появится"
    oninput={onFieldInput}
    onblur={onFieldBlur}></textarea>
</section>

<style>
  .scene-editor-npc-form-top {
    flex: none;
    display: grid;
    grid-template-columns: 148px minmax(0, 1fr);
    align-items: start;
    gap: 16px;
  }

  .scene-editor-npc-form-fields {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .scene-editor-npc-form-stats {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .scene-editor-npc-form-stat {
    min-height: 40px;
    display: grid;
    grid-template-columns: 96px minmax(0, 220px) 56px;
    align-items: center;
    gap: 16px;
    padding: 4px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);

    > span {
      color: var(--text-2);
      font: 400 13px/1.2 var(--font-text);
    }

    output {
      justify-self: end;
      color: var(--text);
      font: 400 13px/1 var(--font-mono);

      i {
        color: var(--text-muted);
        font-style: normal;
      }
    }
  }

  .scene-editor-npc-form-dots {
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 12px));
    justify-content: space-between;
    gap: 2px;

    button {
      position: relative;
      width: 100%;
      aspect-ratio: 1;
      display: block;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--surface-disabled);
      box-shadow: inset 0 0 0 1px var(--line);
      cursor: pointer;
      transition:
        transform 0.15s,
        box-shadow 0.15s;
    }

    /* the hit area is taller than the dot */
    button::after {
      position: absolute;
      inset: -8px -1px;
      content: '';
    }

    button:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: 2px;
    }

    button:disabled {
      cursor: default;
    }
  }

  .scene-editor-npc-form-dots[data-tone='low'] {
    button.is-filled {
      background: var(--red);
      box-shadow: 0 0 5px color-mix(in srgb, var(--red) 60%, transparent);
    }
  }

  .scene-editor-npc-form-dots[data-tone='mid'] {
    button.is-filled {
      background: var(--stat-mid);
      box-shadow: 0 0 5px color-mix(in srgb, var(--stat-mid) 50%, transparent);
    }
  }

  .scene-editor-npc-form-dots[data-tone='high'] {
    button.is-filled {
      background: var(--stat-high);
      box-shadow: 0 0 5px color-mix(in srgb, var(--stat-high) 50%, transparent);
    }
  }

  @media (hover: hover) {
    .scene-editor-npc-form-dots {
      button:hover:not(:disabled) {
        box-shadow:
          inset 0 0 0 1px var(--cyan),
          0 0 6px color-mix(in srgb, var(--cyan) 60%, transparent);
        transform: scale(1.35);
      }
    }
  }
</style>
