<script lang="ts">
  // «О проекте»: the licence and the useful links, open without signing in. Behaviour: docs/layout.md
  import { SOURCE_URL } from '../../../game/game.ts'
  import OuterLayout from '../../layout/OuterLayout.svelte'
  import DialogPanel from '../../ui/DialogPanel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import type { IconName } from '../../ui/Icon.svelte'

  const file = (path: string) => `${SOURCE_URL}/blob/main/${path}`
  const LINKS: { id: string; icon: IconName; title: string; href: string }[] = [
    { id: 'guide-player', icon: 'info', title: 'Инструкция для игроков', href: file('docs/guide-player.md') },
    { id: 'guide-master', icon: 'info', title: 'Инструкция для мастера', href: file('docs/guide-master.md') },
    { id: 'changelog', icon: 'info', title: 'Что нового', href: file('CHANGELOG.md') },
    { id: 'source', icon: 'code', title: 'Исходный код', href: SOURCE_URL },
    { id: 'license', icon: 'code', title: 'Лицензия AGPL-3.0', href: file('LICENSE') },
    { id: 'third-party', icon: 'code', title: 'Чужие материалы и их лицензии', href: file('THIRD-PARTY.md') },
  ]
</script>

<OuterLayout aboutLink={false}>
  <DialogPanel aria-labelledby="about-title" data-testid="about-screen">
    <h2 id="about-title" class="dialog-title">О проекте</h2>
    <p class="dialog-text">Игровой стол для настольных ролевых игр. Код открыт по лицензии AGPL-3.0.</p>
    <nav class="about-links" aria-label="Полезные ссылки">
      {#each LINKS as link (link.id)}
        <SecondaryButton wide href={link.href} target="_blank" rel="noreferrer" data-testid="about-{link.id}">
          <Icon name={link.icon} />{link.title}
        </SecondaryButton>
      {/each}
    </nav>
    <SecondaryButton wide href="#/table" data-testid="about-back">
      <Icon name="arrow-right" />На сайт
    </SecondaryButton>
  </DialogPanel>
</OuterLayout>

<style>
  .about-links {
    display: flex;
    flex-direction: column;
    align-self: stretch;
    gap: 12px;
  }
</style>
