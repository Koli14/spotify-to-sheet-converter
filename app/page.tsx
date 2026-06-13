'use client'

import {useState} from 'react'

type Row = {artistTitle: string; duration: string}
type ConvertResponse = {count: number; rows: Row[]; tsv: string}

export default function Home() {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ConvertResponse | null>(null)
  const [copied, setCopied] = useState(false)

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
      const data = (await res.json()) as ConvertResponse | {error: string}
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

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      if (input.trim() && !loading) handleConvert()
    }
  }

  return (
    <main>
      <h1>Spotify → Sheet converter</h1>
      <p className='lead'>
        Paste a Spotify playlist URL or one or more track URLs. Click <strong>Convert</strong>, then{' '}
        <strong>Copy</strong> and paste into Google Sheets or Excel — each song becomes one row with{' '}
        <em>Artists - Title</em> in column 1 and <em>m:ss</em> duration in column 2.
      </p>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M\n' +
          '\n' +
          'or one URL per line / space-separated:\n' +
          'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC\n' +
          'https://open.spotify.com/track/7ouMYWpwJ422jRcDASZB7P'
        }
      />
      <div className='hint'>Tip: ⌘/Ctrl + Enter to convert.</div>

      <div className='row'>
        <button
          className='primary'
          onClick={handleConvert}
          disabled={loading || !input.trim()}
        >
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
                  <td>{r.artistTitle}</td>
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
    </main>
  )
}
