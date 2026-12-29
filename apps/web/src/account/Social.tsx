import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Pencil, RefreshCw, Send, Trophy, UserPlus, Users } from 'lucide-react'
import { companyMarks, type CompanyMark } from '@king/protocol'
import { ordinal } from '@king/config'
import { CompanyLogo } from '../CompanyLogo'
import { usePlayTogether } from '../useV5'
import { saved, useSession } from '../session'
import { post } from './index'
import './social.css'

type Identity = { nickname: string; company: string; mark: CompanyMark }
type Profile = Identity & { code: string; presence: boolean; leaderboard: boolean; custom: number }
type Contact = Identity & {
  id: string
  relation: 'friend' | 'incoming' | 'outgoing'
  status: string | null
  invitation: string | null
  sent: string | null
  inviteUntil?: number
  privateGame?: number
}
type Roster = {
  ready?: boolean
  count: number
  profile: Profile
  contacts: Contact[]
  blocked: { id: string; nickname: string }[]
  room?: string
}
type Scores = {
  stats: {
    games: number
    wins: number
    solo: number
    bankruptcies: number
    tracked?: number
    attempts?: number | null
    discoveries?: number | null
    income?: number | null
    average: number | null
    best: number | null
  }
  leaders: { self: number; nickname: string; mark: CompanyMark; games: number; wins: number }[]
}
type SocialAction = { type: string } & Record<string, unknown>
type Mutate = (data: SocialAction, note: string) => void
const interval = 25_000
const inboxChanged = 'king-oil-social-change'

export async function getProfile(token: string): Promise<Identity> {
  const p = await post<Profile>('profile', {}, token)
  return { nickname: p.custom ? p.nickname : '', company: p.company, mark: p.mark }
}

// Only poll visible signed-in tabs. The server consults the owner's presence
// preference before recording a heartbeat, even for an active game.
export function useSocialNotice(token: string | undefined) {
  const [count, setCount] = useState(0)
  const room = useSession((s) =>
    s.room && s.seatId && s.room.phase !== 'finished' && s.room.phase !== 'lobby' ? s.room.code : undefined,
  )
  useEffect(() => {
    setCount(0)
    if (!token) return
    let current: AbortController | undefined
    const refresh = () => {
      if (document.hidden) return
      current?.abort()
      const controller = new AbortController()
      current = controller
      post<{ count: number }>('pulse', { room }, token, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setCount(data.count)
        })
        .catch(() => {})
    }
    refresh()
    const timer = setInterval(refresh, interval)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener(inboxChanged, refresh)
    return () => {
      current?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener(inboxChanged, refresh)
    }
  }, [token, room])
  return count
}

function ProfileEditor({ profile, mutate }: { profile: Profile; mutate: Mutate }) {
  const [mark, setMark] = useState(profile.mark)
  const [replace, confirm] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        mutate(
          {
            type: 'profile',
            mark,
            nickname: data.get('nickname'),
            company: data.get('company'),
            presence: data.has('presence'),
            leaderboard: data.has('leaderboard'),
          },
          'Profile saved.',
        )
      }}
    >
      <label>
        Nickname
        <input
          name="nickname"
          data-testid="profile-nickname"
          defaultValue={profile.nickname}
          maxLength={24}
          required
        />
      </label>
      <label>
        Company name
        <input
          name="company"
          data-testid="profile-company"
          defaultValue={profile.company}
          maxLength={40}
          placeholder="Optional"
        />
      </label>
      <div role="group" aria-label="Company logo">
        <b>Company logo</b>
        <div className="so-marks">
          {companyMarks.map((option) => (
            <button
              type="button"
              key={option}
              aria-label={option + ' logo'}
              title={option}
              aria-pressed={option === mark}
              onClick={() => setMark(option)}
            >
              <CompanyLogo mark={option} size={23} />
            </button>
          ))}
        </div>
      </div>
      <small>
        Friends and people you invite to connect see this profile. New games use it as your starting details.
      </small>
      <label className="so-check">
        <input
          name="presence"
          type="checkbox"
          data-testid="profile-presence"
          defaultChecked={profile.presence}
        />
        Show friends when I’m online or in a game
      </label>
      <label className="so-check">
        <input
          name="leaderboard"
          type="checkbox"
          data-testid="profile-leaderboard"
          defaultChecked={profile.leaderboard}
        />
        Share my wins and games on friends’ leaderboards
      </label>
      <button data-testid="profile-save" className="cta">
        <Check size={18} />
        Save profile
      </button>
      {replace ? (
        <div className="so-group">
          <b>Replace your friend code?</b>
          <small>Your old code will stop working. Existing friendships and requests stay in place.</small>
          <div className="so-row">
            <button
              type="button"
              className="so-action"
              onClick={() => {
                confirm(false)
                mutate({ type: 'replace' }, 'Friend code replaced. Your other edits are still here.')
              }}
            >
              Replace code
            </button>
            <button type="button" className="so-action" onClick={() => confirm(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="acct-link" onClick={() => confirm(true)}>
          Replace friend code · {profile.code}
        </button>
      )}
    </form>
  )
}

function Rankings({ scores }: { scores: Scores }) {
  const { stats, leaders } = scores
  const rows = [
    ['Games', stats.games],
    ['Wins', stats.wins],
    ['Win rate', stats.games ? Math.round((100 * stats.wins) / stats.games) + '%' : '—'],
    ['Best net worth', stats.best === null ? '—' : '$' + stats.best.toLocaleString('en-US')],
    ['Solo games', stats.solo],
    ['Table games', stats.games - stats.solo],
    ['Average place', stats.average ?? '—'],
    ['Bankruptcies', stats.bankruptcies],
    ...(stats.tracked === undefined
      ? []
      : [
          ['Drill attempts', stats.attempts ?? '—'],
          ['Discoveries', stats.discoveries ?? '—'],
          [
            'Drilling success',
            stats.attempts ? Math.round((100 * (stats.discoveries ?? 0)) / stats.attempts) + '%' : '—',
          ],
          ['Total income', stats.income == null ? '—' : '$' + stats.income.toLocaleString('en-US')],
        ]),
  ]
  return (
    <div className="so-group">
      <h3>Lifetime stats</h3>
      <dl className="so-stats">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {stats.tracked !== undefined && (
        <small data-testid="stats-coverage">
          Drilling and income cover {stats.tracked} of {stats.games} games. Income includes card payouts,
          pipeline receipts and property sales. Starting cash is excluded.
        </small>
      )}
      <h3>Friends leaderboard</h3>
      <small>Your results and friends who share theirs. Tied first places count as wins.</small>
      <table className="so-table">
        <thead>
          <tr>
            <th>Place</th>
            <th>Player</th>
            <th>Wins</th>
            <th>Games</th>
          </tr>
        </thead>
        <tbody>
          {leaders.map(({ self, nickname, mark, games, wins }, i) => (
            <tr key={i} className={self ? 'so-me' : ''}>
              <td>{games ? ordinal(1 + leaders.findIndex((l) => l.wins === wins)) : '—'}</td>
              <td>
                <CompanyLogo mark={mark} size={16} /> {self ? 'You' : nickname}
              </td>
              <td>{wins}</td>
              <td>{games}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Entry({
  person,
  mutate,
  canInvite,
  inRoom,
}: {
  person: Contact
  mutate: Mutate
  canInvite: boolean
  inRoom: boolean
}) {
  const { id, nickname, mark, company, relation, status, sent, invitation } = person
  const [manage, setManage] = useState(false)
  function invite() {
    const lobby = saved()
    const { seatId, room } = useSession.getState()
    if (!lobby || lobby.code !== room?.code || lobby.seatId !== seatId) return
    mutate(
      { type: 'invite', id, room: lobby.code, token: lobby.token },
      'Invitation sent. It expires in 10 minutes.',
    )
  }
  return (
    <div className="so-entry">
      <div className="so-row">
        <div className="so-logo" aria-hidden>
          <CompanyLogo mark={mark} size={23} />
        </div>
        <div className="so-grow">
          <b>{nickname}</b>
          {company && <small>{company}</small>}
          {status && (
            <small className="so-status" data-online={status !== 'Offline'}>
              {status}
            </small>
          )}
        </div>
        {relation === 'friend' &&
          (sent ? (
            <button
              className="so-action"
              onClick={() => mutate({ type: 'withdraw', invitation: sent }, 'Invitation cancelled.')}
            >
              Cancel invite
            </button>
          ) : (
            canInvite && (
              <button className="so-action so-primary" data-testid="friend-invite" onClick={invite}>
                <Send size={15} />
                Invite
              </button>
            )
          ))}
        {relation !== 'incoming' && (
          <button
            className="acct-link"
            type="button"
            aria-expanded={manage}
            onClick={() => setManage(!manage)}
          >
            {manage ? 'Close' : 'Manage'}
          </button>
        )}
      </div>
      {invitation && (
        <div className="so-group">
          <small>
            {person.privateGame ? 'Invite-only table.' : 'Invited you to play.'}{' '}
            {person.inviteUntil && (
              <>
                Join by{' '}
                {new Date(person.inviteUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                .{' '}
              </>
            )}
            {inRoom && 'Return to the home screen to accept.'}
          </small>
          <div className="so-row">
            {!inRoom && (
              <button
                className="so-action so-primary"
                data-testid="friend-join"
                onClick={() => mutate({ type: 'join', invitation }, '')}
              >
                Join lobby
              </button>
            )}
            <button
              className="so-action"
              onClick={() => mutate({ type: 'dismiss', invitation }, 'Invitation declined.')}
            >
              Decline invite
            </button>
          </div>
        </div>
      )}
      {(manage || relation === 'incoming') && (
        <div className="so-row">
          {relation === 'incoming' && (
            <>
              <button
                className="so-action so-primary"
                data-testid="friend-accept"
                onClick={() => mutate({ type: 'accept', id }, 'Friend added.')}
              >
                Accept
              </button>
              <button
                className="so-action"
                onClick={() => mutate({ type: 'decline', id }, 'Request declined.')}
              >
                Decline
              </button>
            </>
          )}
          {relation === 'outgoing' && (
            <button
              className="so-action"
              onClick={() => mutate({ type: 'cancel', id }, 'Request cancelled.')}
            >
              Cancel request
            </button>
          )}
          {relation === 'friend' && (
            <button className="so-action" onClick={() => mutate({ type: 'remove', id }, 'Friend removed.')}>
              Remove friend
            </button>
          )}
          <button
            className="so-action so-danger"
            onClick={() => mutate({ type: 'block', id }, 'Player blocked. Invitations and requests cleared.')}
          >
            Block
          </button>
        </div>
      )}
    </div>
  )
}

function Group({
  title,
  contacts,
  ...props
}: {
  title: string
  contacts: Contact[]
  mutate: Mutate
  canInvite: boolean
  inRoom: boolean
}) {
  if (!contacts.length) return null
  return (
    <div className="so-list">
      <h3>
        {title} <small>{contacts.length}</small>
      </h3>
      {contacts.map((person) => (
        <Entry key={person.id + person.relation} {...{ person, ...props }} />
      ))}
    </div>
  )
}

export default function Social({ token, close }: { token: string; close: () => void }) {
  const [data, setData] = useState<Roster>()
  const [scores, setScores] = useState<Scores>()
  const [profileOpen, setProfileOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, noteChange] = useState('')
  const [error, fail] = useState('')
  const room = useSession((s) => s.room)
  const seat = useSession((s) => s.seatId)
  const lobby =
    room?.phase === 'lobby' && !room.viewer && room.seats.length < (room.config?.maxPlayers ?? 4)
      ? saved()
      : null
  const together = usePlayTogether()
  const canInvite =
    !room?.rematchLobby &&
    (!room?.inviteOnly || !seat) &&
    !!lobby &&
    lobby.seatId === seat &&
    lobby.code === room?.code
  const pending = useRef<AbortController | null>(null)
  const friends = data?.contacts.filter((p) => p.relation === 'friend') ?? []
  const groups = { mutate, canInvite, inRoom: !!room }
  function info(message = '') {
    noteChange(message)
    fail('')
  }
  async function run(work: (signal: AbortSignal) => Promise<void>, silent = false) {
    if (silent && pending.current) return
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    if (!silent) {
      setBusy(true)
      info()
    }
    try {
      await work(controller.signal)
    } catch (e) {
      if (!silent && !controller.signal.aborted) fail(e instanceof Error ? e.message : 'Try again.')
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }
  async function refresh(signal: AbortSignal) {
    const roster = await post<Roster>('friends', { type: 'list' }, token, signal)
    if (!signal.aborted) setData(roster)
  }
  function mutate(action: SocialAction, message: string) {
    void run(async (signal) => {
      const next = await post<Roster>('friends', action, token, signal)
      if (signal.aborted) return
      window.dispatchEvent(new Event(inboxChanged))
      if (next.room) {
        close()
        location.hash = '/join/' + next.room
        return
      }
      if (action.type === 'profile') setProfileOpen(false)
      setData(next)
      setCode('')
      info(message)
    })
  }
  useEffect(() => {
    void run(refresh)
    const timer = setInterval(() => {
      if (!document.hidden) void run(refresh, true)
    }, interval)
    return () => {
      clearInterval(timer)
      pending.current?.abort()
    }
  }, [token])
  function rankings() {
    void run(async (signal) => {
      const next = await post<Scores>('scores', {}, token, signal)
      if (!signal.aborted) setScores(next)
    })
  }
  const profile = data?.profile
  async function copy() {
    if (!profile) return
    try {
      await navigator.clipboard.writeText(profile.code)
      info('Friend code copied.')
    } catch {
      info('Select your code to copy it manually.')
    }
  }
  const subpage = profileOpen || !!scores
  return (
    <fieldset className="so" aria-label="Friends" aria-busy={busy} disabled={busy}>
      <div className="so-row">
        {subpage ? (
          <button
            className="acct-link"
            onClick={() => {
              setScores(undefined)
              setProfileOpen(false)
              info()
            }}
          >
            <ArrowLeft size={18} />
            Friends
          </button>
        ) : (
          <button className="acct-link" data-testid="social-scores" onClick={rankings}>
            <Trophy size={17} />
            Stats &amp; ranks
          </button>
        )}
        {profileOpen ? (
          <h3>Profile</h3>
        ) : (
          <button
            className="acct-link"
            data-testid="friends-refresh"
            onClick={scores ? rankings : () => void run(refresh)}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {note && (
        <p role="status" className="so-note">
          {note}
        </p>
      )}
      {busy && !data && <p role="status">Loading friends…</p>}
      {scores ? (
        <Rankings scores={scores} />
      ) : (
        profile &&
        data &&
        (profileOpen ? (
          <ProfileEditor {...{ profile, mutate }} />
        ) : (
          <>
            <div className="so-id">
              <div className="so-row">
                <div className="so-logo">
                  <CompanyLogo mark={profile.mark} size={26} />
                </div>
                <div className="so-grow">
                  <b>{profile.nickname}</b>
                  {profile.company && <small>{profile.company}</small>}
                </div>
                <button
                  className="acct-link"
                  data-testid="social-profile"
                  onClick={() => {
                    info()
                    setProfileOpen(true)
                  }}
                >
                  <Pencil size={15} />
                  Edit profile
                </button>
              </div>
              <div className="so-row">
                <div className="so-grow">
                  <small>My friend code</small>
                  <strong data-testid="friend-code">
                    {profile.code.slice(0, 4)} {profile.code.slice(4)}
                  </strong>
                </div>
                <button className="so-action" onClick={copy}>
                  <Copy size={15} />
                  Copy
                </button>
              </div>
            </div>
            {together &&
              (profile.presence ? (
                <label className="so-check">
                  <input
                    type="checkbox"
                    data-testid="available"
                    checked={!!data.ready}
                    onChange={(e) =>
                      mutate(
                        { type: 'availability', ready: e.target.checked },
                        e.target.checked
                          ? 'Friends can see you’re ready while online on this device.'
                          : 'Availability cleared.',
                      )
                    }
                  />
                  Ready to play · visible to friends
                </label>
              ) : (
                <small>Enable online status in Edit profile to tell friends you’re ready to play.</small>
              ))}
            <Group {...groups} title="Game invitations" contacts={friends.filter((p) => p.invitation)} />
            <Group
              {...groups}
              title="Friend requests"
              contacts={data.contacts.filter((p) => p.relation === 'incoming')}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault()
                mutate({ type: 'request', code }, 'Friend request sent.')
              }}
            >
              <label htmlFor="friend-code">Add a friend</label>
              <div className="so-row">
                <input
                  id="friend-code"
                  data-testid="friend-input"
                  placeholder="Friend code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  maxLength={16}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <button
                  className="so-action so-primary"
                  data-testid="friend-request"
                  disabled={code.replace(/[ -]/g, '').length !== 8}
                >
                  <UserPlus size={17} />
                  Send
                </button>
              </div>
            </form>
            <Group
              {...groups}
              title="Ready to play"
              contacts={friends.filter((p) => !p.invitation && p.status === 'Ready to play')}
            />
            <Group
              {...groups}
              title="Friends"
              contacts={friends.filter((p) => !p.invitation && p.status !== 'Ready to play')}
            />
            {!friends.length && (
              <div className="so-empty">
                <Users size={22} />
                <p>
                  Share your code or enter a friend’s code. Once connected, invite them from an open lobby.
                </p>
              </div>
            )}
            {friends.length > 0 && !canInvite && !room?.inviteOnly && !room?.rematchLobby && (
              <small>Host or join a shared lobby with a free seat to invite friends.</small>
            )}
            <Group
              {...groups}
              title="Sent requests"
              contacts={data.contacts.filter((p) => p.relation === 'outgoing')}
            />
            {!!data.blocked.length && (
              <div className="so-list">
                <h3>Blocked</h3>
                {data.blocked.map((p) => (
                  <div className="so-row" key={p.id}>
                    <b>{p.nickname}</b>
                    <button
                      className="so-action"
                      onClick={() => mutate({ type: 'unblock', id: p.id }, 'Player unblocked.')}
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ))
      )}
    </fieldset>
  )
}
