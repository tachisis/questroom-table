<script lang="ts">
  // The only time the password of a new player is on the screen: it is not stored anywhere in readable form
  import type { ProfileId } from '../../repositories/profiles.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import PrimaryButton from '../../ui/PrimaryButton.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import { openPlayerCharacter } from '../characters/requested-character.ts'

  interface Props {
    id: ProfileId
    name: string
    password: string
    onclose: () => void
  }
  let { id, name, password, onclose }: Props = $props()

  let copying = $state<'idle' | 'done' | 'failed'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(`Профиль: ${name}\nПароль: ${password}`)
      copying = 'done'
    } catch (error) {
      console.error(error)
      copying = 'failed'
    }
  }
</script>

<aside
  class="materials-pane materials-panel"
  aria-labelledby="players-created-title"
  data-testid="players-created"
  data-profile-id={id}
>
  <span class="iridescent-border" aria-hidden="true"></span>
  <header class="materials-head">
    <BlockTitle id="players-created-title">Игрок добавлен</BlockTitle>
    <IconButton icon="close" label="Закрыть" data-testid="players-close" onclick={onclose} />
  </header>
  <div class="materials-scroll">
    <StatusMessage tone="info" icon="check" role="status">{name} уже на экране входа.</StatusMessage>
    <div class="players-created-access">
      <dl>
        <FieldLabel as="dt">Профиль</FieldLabel>
        <dd>{name}</dd>
        <FieldLabel as="dt">Пароль</FieldLabel>
        <dd class="players-created-password" data-testid="players-created-password">{password}</dd>
      </dl>
      <SecondaryButton data-testid="players-copy" data-copied={copying === 'done'} onclick={() => void copy()}>
        {copying === 'done' ? 'Скопировано' : 'Скопировать имя и пароль'}
      </SecondaryButton>
      {#if copying === 'failed'}
        <StatusMessage tone="error" role="alert">Не скопировалось. Выдели пароль и скопируй его сам.</StatusMessage>
      {/if}
    </div>
    <StatusMessage>
      Передай пароль игроку сейчас: после закрытия панели его уже не посмотреть, можно только задать новый.
    </StatusMessage>
    <div class="players-section">
      <FieldLabel as="p">Персонаж</FieldLabel>
      <StatusMessage>
        Карточка создана и пока подписана именем игрока. ФИО, портрет и биографию добавь в «Персонажах».
      </StatusMessage>
      <SecondaryButton data-testid="players-open-character" onclick={() => openPlayerCharacter(id)}>
        Открыть карточку
      </SecondaryButton>
    </div>
  </div>
  <footer class="materials-foot">
    <div class="materials-foot-actions">
      <PrimaryButton size="small" data-testid="players-done" onclick={onclose}><span>Готово</span></PrimaryButton>
    </div>
  </footer>
</aside>

<style>
  .players-created-access {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
    padding: 16px;
    background: color-mix(in srgb, var(--surface-disabled) 60%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cyan) 30%, transparent);

    dl {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: baseline;
      gap: 12px 16px;
      margin: 0;
    }

    dd {
      margin: 0;
      color: var(--text-strong);
      overflow-wrap: anywhere;
    }
  }

  .players-created-password {
    font: 500 15px/1.2 var(--font-mono);
    letter-spacing: 0.1em;
  }
</style>
