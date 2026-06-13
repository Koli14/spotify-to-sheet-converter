'use client'

import {useEffect, useState} from 'react'

type Row = {artistTitle: string; url: string; duration: string}
type ConvertResponse = {
  count: number
  rows: Row[]
  tsv: string
  warning: string | null
}
type MeResponse = {loggedIn: boolean; displayName: string | null}

export default function Home() {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ConvertResponse | null>(null)
  const [copied, setCopied] = useState(false)
  const [me, setMe] = useState<MeResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/me')
      .then((r) => r.json() as Promise<MeResponse>)
      .then((data) => {
        if (!cancelled) setMe(data)
      })
      .catch(() => {
        if (!cancelled) setMe({loggedIn: false, displayName: null})
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    // Surface auth errors from /api/auth/spotify/callback?auth_error=…
    const url = new URL(window.location.href)
    const authError = url.searchParams.get('auth_error')
    if (authError) {
      setError(`Login failed: ${authError}`)
      url.searchParams.delete('auth_error')
      window.history.replaceState({}, '', url.toString())
    }
  }, [])

  async function handleConvert() {
    setLoading(true)
    setError(null)
    setResult(null)
    setCopied(false)
    try {
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({input}),
      })
      const data = (await res.json()) as ConvertResponse | {error: string; needsLogin?: boolean}
      if (!res.ok || 'error' in data) {
        const message = 'error' in data ? data.error : 'Request failed.'
        setError(message)
        return
      }
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCopy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.tsv)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clipboard write failed.')
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/spotify/logout', {method: 'POST'})
    setMe({loggedIn: false, displayName: null})
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      if (input.trim() && !loading) handleConvert()
    }
  }

  return (
    <main>
      <header className='header'>
        <h1>Spotify → Sheet converter</h1>
        <div className='auth'>
          {me === null ? (
            <span className='muted'>…</span>
          ) : me.loggedIn ? (
            <>
              <span className='muted'>
                {me.displayName ? `Logged in as ${me.displayName}` : 'Logged in'}
              </span>
              <button className='secondary small' onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <a className='button primary small' href='/api/auth/spotify/login'>
              Log in with Spotify
            </a>
          )}
        </div>
      </header>

      <p className='lead'>
        Two ways to use this: paste a Spotify <strong>playlist URL</strong> (requires Spotify login)
        or paste one or more <strong>track URLs</strong> (no login needed). Click <strong>Convert</strong>,
        then <strong>Copy</strong> and paste into Google Sheets or Excel — each song lands on its own row with{' '}
        <em>Artists - Title</em> in column 1 and <em>m:ss</em> duration in column 2.
      </p>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          'A playlist URL (login required):\n' +
          'https://open.spotify.com/playlist/<id>\n' +
          '\n' +
          '— or one or more track URLs (no login needed):\n' +
          'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC\n' +
          'https://open.spotify.com/track/7ouMYWpwJ422jRcDASZB7P'
        }
      />
      <div className='hint'>Tip: ⌘/Ctrl + Enter to convert.</div>

      <div className='row'>
        <button className='primary' onClick={handleConvert} disabled={loading || !input.trim()}>
          {loading ? 'Converting…' : 'Convert'}
        </button>
        {result && (
          <>
            <button className='secondary' onClick={handleCopy}>
              Copy {result.count} {result.count === 1 ? 'row' : 'rows'} to clipboard
            </button>
            {copied && <span className='copied'>Copied — paste into a sheet</span>}
          </>
        )}
      </div>

      {error && <div className='error'>{error}</div>}

      {result?.warning && <div className='warning'>{result.warning}</div>}

      {result && result.rows.length > 0 && (
        <section className='results'>
          <div className='results-header'>
            <div className='results-title'>Preview ({result.count})</div>
            <div className='muted'>Tab-separated · one row per song</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Artists - Title</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  <td>
                    <a className='track-link' href={r.url} target='_blank' rel='noreferrer'>
                      {r.artistTitle}
                    </a>
                  </td>
                  <td className='duration'>{r.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {result && result.rows.length === 0 && (
        <div className='muted' style={{marginTop: 24}}>
          No tracks found.
        </div>
      )}

      <footer className='footer'>
        Track metadata provided by{' '}
        <a href='https://www.spotify.com' target='_blank' rel='noreferrer'>
          Spotify
        </a>
        . This app is not affiliated with Spotify.
      </footer>
    </main>
  )
}
