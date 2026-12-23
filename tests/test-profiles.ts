// Who the tests sign in as. The site is not tied to one game, so ids of players live only in the settings:
// TEST_PASSWORD_<ID> of the master and of one player. With several players the first one by id is taken.
const playerKey = Object.keys(process.env)
  .filter((key) => key.startsWith('TEST_PASSWORD_') && key !== 'TEST_PASSWORD_MASTER' && process.env[key])
  .sort()[0]

export const PLAYER_ID = playerKey?.slice('TEST_PASSWORD_'.length).toLowerCase() ?? ''
export const PLAYER_PASSWORD = playerKey ? process.env[playerKey]! : ''
export const MASTER_PASSWORD = process.env.TEST_PASSWORD_MASTER ?? ''

// All participants of the test project in the common order, master first. global-setup reads them from the database
// and passes them to the workers through the environment.
export const PARTICIPANTS_ENV = 'E2E_PARTICIPANTS'
const participants: { id: string; name: string }[] = JSON.parse(process.env[PARTICIPANTS_ENV] ?? '[]')
export const PROFILE_IDS = participants.map(({ id }) => id)
export const PLAYER_NAME = participants.find(({ id }) => id === PLAYER_ID)?.name ?? ''
export const ALL_PLAYER_IDS = PROFILE_IDS.filter((id) => id !== 'master')
export const [OTHER_PLAYER_ID, THIRD_PLAYER_ID] = ALL_PLAYER_IDS.filter((id) => id !== PLAYER_ID)
