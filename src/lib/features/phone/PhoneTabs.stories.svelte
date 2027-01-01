<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import PhoneTabs from './PhoneTabs.svelte'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneTabs',
    id: 'phone-phonetabs',
    component: PhoneTabs,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    argTypes: { current: { control: 'inline-radio', options: ['messages', 'contacts'] } },
    args: { current: 'messages', unread: 0, canCompose: false, onselect: () => {} },
  })
</script>

<Story name="Игрок" args={{ unread: 2 }} />
<Story name="Мастер" args={{ canCompose: true, unread: 2 }} />
<Story name="Открыты контакты" args={{ current: 'contacts' }} />
