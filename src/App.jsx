import { useEffect, useRef, useState } from 'react'

const WINNING_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

function checkWinner(cells) {
  for (let [a, b, c] of WINNING_LINES) {
    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return cells[a]
  }
  return null
}

function isFull(cells) {
  return cells.every((c) => c !== null)
}

const initialBoard = () => ({
  sectors: Array(9)
    .fill(null)
    .map(() => Array(9).fill(null)),
  sectorWinners: Array(9).fill(null),
  currentPlayer: Math.random() < 0.5 ? 'X' : 'O',
  activeSector: null,
  winner: null,
  isDraw: false,
  moveCount: 0,
})

async function getAIMove(board) {
  const state = {
    sectors: board.sectors,
    sectorWinners: board.sectorWinners,
    activeSector: board.activeSector,
    currentPlayer: board.currentPlayer,
  }

  const validSectors =
    state.activeSector !== null &&
    !state.sectorWinners[state.activeSector] &&
    !isFull(state.sectors[state.activeSector])
      ? [state.activeSector]
      : state.sectors
          .map((s, i) => (!state.sectorWinners[i] && !isFull(s) ? i : -1))
          .filter((i) => i !== -1)

  const prompt = `You are playing Ultimate Tic-Tac-Toe as player O (hard difficulty).

Game state:
- You are: O, opponent is: X
- Active sector constraint: ${state.activeSector !== null ? `must play in sector ${state.activeSector} if possible` : 'free to choose any sector'}
- Valid sectors to play in: [${validSectors.join(', ')}]
- Sector winners: ${JSON.stringify(state.sectorWinners)} (null=open, X=won by X, O=won by O, D=draw)
- Board (each sector has 9 cells, null=empty): ${JSON.stringify(state.sectors)}

Rules reminder:
- Win a sector by getting 3 in a row within it
- The cell index you pick in a sector sends the opponent to that sector next
- You win the game by winning ANY sector

Strategy: prioritize winning a sector, block opponent from winning, control which sector you send opponent to.

Respond with ONLY a JSON object: {"sector": <0-8>, "cell": <0-8>}
The sector must be from valid sectors. The cell must be empty (null) in that sector.`

  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey
  if (apiKey) headers['anthropic-version'] = '2023-06-01'

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 100,
        messages: [{ role: 'user', content: prompt }],
      }),
    })
    const data = await res.json()
    const text = data.content?.map((b) => b.text || '').join('') || ''
    const clean = text.replace(/```json|```/g, '').trim()
    const parsed = JSON.parse(clean)
    if (
      validSectors.includes(parsed.sector) &&
      parsed.cell >= 0 &&
      parsed.cell <= 8 &&
      state.sectors[parsed.sector][parsed.cell] === null
    )
      return parsed
  } catch (e) {}

  const si = validSectors[Math.floor(Math.random() * validSectors.length)]
  const emptyCells = state.sectors[si].map((c, i) => (c === null ? i : -1)).filter((i) => i !== -1)
  return { sector: si, cell: emptyCells[Math.floor(Math.random() * emptyCells.length)] }
}

function applyMove(board, sector, cell) {
  const next = {
    ...board,
    sectors: board.sectors.map((s, si) =>
      si === sector ? s.map((c, ci) => (ci === cell ? board.currentPlayer : c)) : s,
    ),
    sectorWinners: [...board.sectorWinners],
    moveCount: board.moveCount + 1,
  }
  const w = checkWinner(next.sectors[sector])
  if (w) next.sectorWinners[sector] = w
  else if (isFull(next.sectors[sector])) next.sectorWinners[sector] = 'D'

  // Check game winner — first player to win ANY sector wins
  if (w && w !== 'D') {
    next.winner = w
    next.activeSector = null
    return next
  }

  const allDone = next.sectorWinners.every((s) => s !== null)
  if (allDone) {
    next.isDraw = true
    next.activeSector = null
    return next
  }

  const nextSector = cell
  const nextSectorAvail = !next.sectorWinners[nextSector] && !isFull(next.sectors[nextSector])
  next.activeSector = nextSectorAvail ? nextSector : null
  next.currentPlayer = board.currentPlayer === 'X' ? 'O' : 'X'
  return next
}

function roomKey(code) {
  return `uttt-room-${code}`
}
function genCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

function Cell({ value, onClick, disabled, isActive }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || !!value}
      style={{
        width: '100%',
        aspectRatio: '1',
        background: value
          ? 'transparent'
          : isActive
            ? 'rgba(255,255,255,0.06)'
            : 'rgba(255,255,255,0.02)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 6,
        cursor: !value && !disabled ? 'pointer' : 'default',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 'clamp(10px, 1.8vw, 20px)',
        fontWeight: 800,
        color: value === 'X' ? '#a78bfa' : '#34d399',
        transition: 'all 0.15s',
        fontFamily: 'inherit',
      }}
      onMouseEnter={(e) => {
        if (!value && !disabled) e.target.style.background = 'rgba(255,255,255,0.1)'
      }}
      onMouseLeave={(e) => {
        if (!value && !disabled)
          e.target.style.background = isActive ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)'
      }}
    >
      {value}
    </button>
  )
}

function Sector({ cells, winner, isActive, canPlay, onCellClick, sectorIdx }) {
  return (
    <div
      style={{
        position: 'relative',
        padding: 4,
        borderRadius: 10,
        background: isActive
          ? 'linear-gradient(135deg, rgba(167,139,250,0.15), rgba(52,211,153,0.15))'
          : 'rgba(255,255,255,0.03)',
        border: isActive
          ? '1.5px solid rgba(167,139,250,0.5)'
          : winner
            ? winner === 'X'
              ? '1.5px solid rgba(167,139,250,0.3)'
              : winner === 'O'
                ? '1.5px solid rgba(52,211,153,0.3)'
                : '1.5px solid rgba(255,255,255,0.1)'
            : '1.5px solid rgba(255,255,255,0.07)',
        transition: 'all 0.3s',
        boxShadow: isActive ? '0 0 20px rgba(167,139,250,0.2)' : 'none',
      }}
    >
      {winner && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 8,
            background:
              winner === 'X'
                ? 'rgba(167,139,250,0.15)'
                : winner === 'O'
                  ? 'rgba(52,211,153,0.15)'
                  : 'rgba(255,255,255,0.05)',
            fontSize: 'clamp(24px, 5vw, 52px)',
            fontWeight: 900,
            color:
              winner === 'X' ? '#a78bfa' : winner === 'O' ? '#34d399' : 'rgba(255,255,255,0.2)',
            zIndex: 2,
            backdropFilter: 'blur(2px)',
          }}
        >
          {winner === 'D' ? '·' : winner}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 3 }}>
        {cells.map((c, ci) => (
          <Cell
            key={ci}
            value={c}
            isActive={isActive}
            disabled={!canPlay || !!winner}
            onClick={() => onCellClick(sectorIdx, ci)}
          />
        ))}
      </div>
    </div>
  )
}

function StatusBar({ board, mode, mySymbol, aiThinking, waitingForOpponent }) {
  const { winner, isDraw, currentPlayer, activeSector } = board
  let msg = '',
    color = '#fff'

  if (winner) {
    if (mode === 'ai') msg = winner === mySymbol ? '🏆 Ты победил!' : '🤖 ИИ победил'
    else if (mode === 'multi') msg = winner === mySymbol ? '🏆 Ты победил!' : '😔 Противник победил'
    else msg = `🏆 Победил ${winner}!`
    color = winner === 'X' ? '#a78bfa' : '#34d399'
  } else if (isDraw) {
    msg = '🤝 Ничья!'
    color = '#94a3b8'
  } else if (aiThinking) {
    msg = '🤖 ИИ думает...'
    color = '#fbbf24'
  } else if (waitingForOpponent) {
    msg = '⏳ Ожидание противника...'
    color = '#94a3b8'
  } else {
    const isMyTurn =
      mode === 'local' ||
      (mode === 'ai' && currentPlayer === mySymbol) ||
      (mode === 'multi' && currentPlayer === mySymbol)
    const who =
      mode === 'local'
        ? `Ход игрока ${currentPlayer}`
        : isMyTurn
          ? 'Твой ход'
          : mode === 'ai'
            ? 'Ход ИИ'
            : 'Ход противника'
    const where = activeSector !== null ? ` → сектор ${activeSector + 1}` : ' → любой сектор'
    msg = who + where
    color = currentPlayer === 'X' ? '#a78bfa' : '#34d399'
  }

  return (
    <div
      style={{
        textAlign: 'center',
        padding: '10px 20px',
        borderRadius: 12,
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.08)',
        fontSize: 'clamp(13px, 2vw, 16px)',
        fontWeight: 600,
        color,
        letterSpacing: '0.02em',
        minHeight: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {msg}
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState('menu')
  const [mode, setMode] = useState(null)
  const [mySymbol, setMySymbol] = useState('X')
  const [board, setBoard] = useState(null)
  const [aiThinking, setAiThinking] = useState(false)
  const [roomCode, setRoomCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [multiRole, setMultiRole] = useState(null)
  const [waitingForOpponent, setWaitingForOpponent] = useState(false)
  const [multiError, setMultiError] = useState('')
  const pollRef = useRef(null)
  const mySymbolRef = useRef(mySymbol)
  mySymbolRef.current = mySymbol
  const hasApiKey = !!import.meta.env.VITE_ANTHROPIC_API_KEY

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const saveRoom = async (code, state) => {
    try {
      await window.storage.set(roomKey(code), JSON.stringify(state))
    } catch (e) {}
  }

  const loadRoom = async (code) => {
    try {
      const r = await window.storage.get(roomKey(code))
      return r ? JSON.parse(r.value) : null
    } catch (e) {
      return null
    }
  }

  const startPolling = (code, role) => {
    stopPolling()
    pollRef.current = setInterval(async () => {
      const room = await loadRoom(code)
      if (!room) return
      if (role === 'host' && !room.guestJoined) return
      setWaitingForOpponent(false)
      setBoard(room.board)
    }, 1500)
  }

  useEffect(() => () => stopPolling(), [])

  useEffect(() => {
    if (!board || mode !== 'ai') return
    if (board.winner || board.isDraw) return
    if (board.currentPlayer !== (mySymbol === 'X' ? 'O' : 'X')) return
    setAiThinking(true)
    getAIMove(board).then((move) => {
      setAiThinking(false)
      setBoard((prev) => applyMove(prev, move.sector, move.cell))
    })
  }, [board, mode])

  const handleCellClick = async (si, ci) => {
    if (!board || board.winner || board.isDraw || aiThinking) return
    if (mode === 'ai' && board.currentPlayer !== mySymbol) return
    if (mode === 'multi' && board.currentPlayer !== mySymbolRef.current) return

    const validSectors =
      board.activeSector !== null &&
      !board.sectorWinners[board.activeSector] &&
      !isFull(board.sectors[board.activeSector])
        ? [board.activeSector]
        : board.sectors
            .map((s, i) => (!board.sectorWinners[i] && !isFull(s) ? i : -1))
            .filter((i) => i !== -1)
    if (!validSectors.includes(si)) return
    if (board.sectors[si][ci] !== null) return

    const newBoard = applyMove(board, si, ci)
    setBoard(newBoard)

    if (mode === 'multi') {
      const room = await loadRoom(roomCode)
      if (room) {
        room.board = newBoard
        await saveRoom(roomCode, room)
      }
    }
  }

  const startLocal = () => {
    setMode('local')
    setMySymbol('X')
    setBoard(initialBoard())
    setScreen('game')
  }
  const startAI = () => {
    const sym = Math.random() < 0.5 ? 'X' : 'O'
    setMode('ai')
    setMySymbol(sym)
    setBoard(initialBoard())
    setScreen('game')
  }

  const createRoom = async () => {
    const code = genCode()
    const b = initialBoard()
    setMySymbol('X')
    setRoomCode(code)
    setMultiRole('host')
    setMode('multi')
    setBoard(b)
    setWaitingForOpponent(true)
    await saveRoom(code, { board: b, hostSymbol: 'X', guestJoined: false })
    setScreen('game')
    startPolling(code, 'host')
  }

  const joinRoom = async () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length < 4) {
      setMultiError('Введи код комнаты')
      return
    }
    const room = await loadRoom(code)
    if (!room) {
      setMultiError('Комната не найдена')
      return
    }
    const sym = room.hostSymbol === 'X' ? 'O' : 'X'
    room.guestJoined = true
    await saveRoom(code, room)
    setMySymbol(sym)
    setRoomCode(code)
    setMultiRole('guest')
    setMode('multi')
    setBoard(room.board)
    setWaitingForOpponent(false)
    setScreen('game')
    startPolling(code, 'guest')
  }

  const resetGame = () => {
    stopPolling()
    setScreen('menu')
    setBoard(null)
    setMode(null)
    setAiThinking(false)
    setWaitingForOpponent(false)
    setRoomCode('')
    setJoinCode('')
    setMultiError('')
  }

  const canInteract = (si) => {
    if (!board || board.winner || board.isDraw || aiThinking || waitingForOpponent) return false
    if (mode === 'ai' && board.currentPlayer !== mySymbol) return false
    if (mode === 'multi' && board.currentPlayer !== mySymbolRef.current) return false
    const validSectors =
      board.activeSector !== null &&
      !board.sectorWinners[board.activeSector] &&
      !isFull(board.sectors[board.activeSector])
        ? [board.activeSector]
        : board.sectors
            .map((s, i) => (!board.sectorWinners[i] && !isFull(s) ? i : -1))
            .filter((i) => i !== -1)
    return validSectors.includes(si)
  }

  const isActiveSector = (si) => {
    if (!board) return false
    const validSectors =
      board.activeSector !== null &&
      !board.sectorWinners[board.activeSector] &&
      !isFull(board.sectors[board.activeSector])
        ? [board.activeSector]
        : board.sectors
            .map((s, i) => (!board.sectorWinners[i] && !isFull(s) ? i : -1))
            .filter((i) => i !== -1)
    return validSectors.includes(si)
  }

  const bgStyle = {
    minHeight: '100vh',
    width: '100%',
    background: 'linear-gradient(135deg, #0a0a0f 0%, #0f0a1a 50%, #0a1a0f 100%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: "'Inter', 'SF Pro Display', system-ui, sans-serif",
    color: '#fff',
    padding: '20px 16px',
    boxSizing: 'border-box',
  }

  const Footer = () => (
    <div
      style={{
        marginTop: 32,
        textAlign: 'center',
        color: 'rgba(255,255,255,0.25)',
        fontSize: 13,
        lineHeight: 1.6,
      }}
    >
      <span>Разработано совместно с </span>
      <a
        href="https://claude.ai"
        target="_blank"
        rel="noopener noreferrer"
        style={{
          background: 'linear-gradient(135deg, #a78bfa, #34d399)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        Claude AI
      </a>
      <br />
      <span style={{ fontWeight: 600, color: 'rgba(255,255,255,0.4)' }}>Kraymorn</span>
    </div>
  )

  if (screen === 'menu')
    return (
      <div style={bgStyle}>
        <div style={{ textAlign: 'center', maxWidth: 440, width: '100%' }}>
          <div style={{ marginBottom: 8 }}>
            <span
              style={{
                fontSize: 'clamp(32px, 8vw, 56px)',
                fontWeight: 900,
                letterSpacing: '-0.03em',
                background: 'linear-gradient(135deg, #a78bfa, #34d399)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Ultimate
            </span>
            <br />
            <span
              style={{
                fontSize: 'clamp(14px, 3vw, 20px)',
                fontWeight: 500,
                color: 'rgba(255,255,255,0.4)',
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
              }}
            >
              Tic-Tac-Toe
            </span>
          </div>

          <div
            style={{
              width: 60,
              height: 2,
              background: 'linear-gradient(90deg, #a78bfa, #34d399)',
              margin: '20px auto 36px',
              borderRadius: 2,
            }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              {
                label: '⚔️  Локальная игра',
                sub: 'Два игрока на одном устройстве',
                action: startLocal,
                grad: 'rgba(167,139,250,0.15)',
                border: 'rgba(167,139,250,0.3)',
                disabled: false,
              },
              {
                label: '🤖  Против ИИ',
                sub: 'Сложный противник на базе Claude',
                action: startAI,
                grad: 'rgba(251,191,36,0.1)',
                border: 'rgba(251,191,36,0.3)',
                disabled: !hasApiKey,
              },
            ].map((btn) => (
              <button
                key={btn.label}
                onClick={btn.disabled ? undefined : btn.action}
                disabled={btn.disabled}
                style={{
                  padding: '18px 24px',
                  borderRadius: 14,
                  border: `1px solid ${btn.border}`,
                  background: btn.grad,
                  cursor: btn.disabled ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.2s',
                  color: btn.disabled ? 'rgba(255,255,255,0.5)' : '#fff',
                  fontFamily: 'inherit',
                  opacity: btn.disabled ? 0.6 : 1,
                }}
                onMouseEnter={(e) => !btn.disabled && (e.currentTarget.style.transform = 'translateY(-2px)')}
                onMouseLeave={(e) => (e.currentTarget.style.transform = 'translateY(0)')}
              >
                <div style={{ fontSize: 16, fontWeight: 700 }}>{btn.label}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 3 }}>
                  {btn.sub}
                </div>
              </button>
            ))}

            {!hasApiKey && (
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: 10,
                  background: 'rgba(248,113,113,0.12)',
                  border: '1px solid rgba(248,113,113,0.35)',
                  color: 'rgba(254,226,226,0.95)',
                  fontSize: 13,
                  lineHeight: 1.4,
                }}
              >
                Без API Key от Claude режим игры: Против ИИ не работает
              </div>
            )}

            <div
              style={{
                padding: 20,
                borderRadius: 14,
                border: '1px solid rgba(52,211,153,0.3)',
                background: 'rgba(52,211,153,0.08)',
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>🌐 Мультиплеер</div>
              <button
                onClick={createRoom}
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: 10,
                  marginBottom: 10,
                  background: 'linear-gradient(135deg, #a78bfa, #34d399)',
                  border: 'none',
                  color: '#000',
                  fontWeight: 800,
                  fontSize: 14,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  transition: 'opacity 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.85')}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
              >
                Создать комнату
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value.toUpperCase())
                    setMultiError('')
                  }}
                  placeholder="Код комнаты"
                  maxLength={8}
                  style={{
                    flex: 1,
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.15)',
                    color: '#fff',
                    fontFamily: 'inherit',
                    fontSize: 14,
                    fontWeight: 600,
                    letterSpacing: '0.1em',
                    outline: 'none',
                  }}
                />
                <button
                  onClick={joinRoom}
                  style={{
                    padding: '12px 18px',
                    borderRadius: 10,
                    background: 'rgba(52,211,153,0.2)',
                    border: '1px solid rgba(52,211,153,0.4)',
                    color: '#34d399',
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  Войти
                </button>
              </div>
              {multiError && (
                <div style={{ color: '#f87171', fontSize: 12, marginTop: 8 }}>{multiError}</div>
              )}
            </div>
          </div>
          <Footer />
        </div>
      </div>
    )

  return (
    <div style={bgStyle}>
      <div style={{ width: '100%', maxWidth: 640 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <button
            onClick={resetGame}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.6)',
              cursor: 'pointer',
              fontSize: 13,
              fontFamily: 'inherit',
            }}
          >
            ← Меню
          </button>
          <div
            style={{
              fontSize: 'clamp(14px, 3vw, 18px)',
              fontWeight: 800,
              background: 'linear-gradient(135deg, #a78bfa, #34d399)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Ultimate TTT
          </div>
          {mode === 'ai' || mode === 'multi' ? (
            <div
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                fontSize: 12,
                color: 'rgba(255,255,255,0.5)',
              }}
            >
              Ты:{' '}
              <span style={{ color: mySymbol === 'X' ? '#a78bfa' : '#34d399', fontWeight: 700 }}>
                {mySymbol}
              </span>
            </div>
          ) : (
            <div style={{ width: 70 }} />
          )}
        </div>

        {mode === 'multi' && multiRole === 'host' && (
          <div
            style={{
              marginBottom: 12,
              padding: '10px 16px',
              borderRadius: 10,
              background: 'rgba(167,139,250,0.1)',
              border: '1px solid rgba(167,139,250,0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>Код комнаты:</span>
            <span
              style={{ color: '#a78bfa', fontWeight: 800, fontSize: 18, letterSpacing: '0.15em' }}
            >
              {roomCode}
            </span>
            <button
              onClick={() => navigator.clipboard?.writeText(roomCode)}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                background: 'rgba(167,139,250,0.2)',
                border: '1px solid rgba(167,139,250,0.4)',
                color: '#a78bfa',
                fontSize: 11,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Копировать
            </button>
          </div>
        )}

        {board && (
          <div style={{ marginBottom: 14 }}>
            <StatusBar
              board={board}
              mode={mode}
              mySymbol={mySymbol}
              aiThinking={aiThinking}
              waitingForOpponent={waitingForOpponent}
            />
          </div>
        )}

        {board && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3,1fr)',
              gap: 'clamp(4px, 1.5vw, 10px)',
              padding: 'clamp(6px, 2vw, 14px)',
              background: 'rgba(255,255,255,0.02)',
              borderRadius: 16,
              border: '1px solid rgba(255,255,255,0.06)',
              boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
            }}
          >
            {board.sectors.map((cells, si) => (
              <Sector
                key={si}
                sectorIdx={si}
                cells={cells}
                winner={board.sectorWinners[si]}
                isActive={isActiveSector(si)}
                canPlay={canInteract(si)}
                onCellClick={handleCellClick}
              />
            ))}
          </div>
        )}

        {board && (board.winner || board.isDraw) && (
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button
              onClick={() => {
                if (mode === 'local') startLocal()
                else if (mode === 'ai') startAI()
                else resetGame()
              }}
              style={{
                flex: 1,
                padding: '14px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #a78bfa, #34d399)',
                border: 'none',
                color: '#000',
                fontWeight: 800,
                fontSize: 15,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Играть снова
            </button>
            <button
              onClick={resetGame}
              style={{
                padding: '14px 20px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.6)',
                fontWeight: 600,
                fontSize: 15,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              Меню
            </button>
          </div>
        )}
        <Footer />
      </div>
    </div>
  )
}
