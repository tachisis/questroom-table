<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import PhoneStoryFrame from '../../../../.storybook/PhoneStoryFrame.svelte'
  import PhoneContactForm from './PhoneContactForm.svelte'

  const { Story } = defineMeta({
    title: 'Телефон/PhoneContactForm',
    component: PhoneContactForm,
    decorators: [() => ({ Component: PhoneStoryFrame })],
    args: { savedName: '', onsave: () => Promise.resolve(true), onclose: () => {} },
  })
</script>

<Story name="Новый контакт" />
<Story name="Сохранённый контакт" args={{ savedName: 'Голос из будки' }} />
