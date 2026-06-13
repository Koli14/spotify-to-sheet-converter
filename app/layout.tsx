import type {Metadata} from 'next'
import type {ReactNode} from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'Spotify → Sheet converter',
  description:
    'Convert a Spotify playlist or track URLs into rows you can paste into Google Sheets or Excel.',
}

export default function RootLayout({children}: {children: ReactNode}) {
  return (
    <html lang='en'>
      <body>{children}</body>
    </html>
  )
}
