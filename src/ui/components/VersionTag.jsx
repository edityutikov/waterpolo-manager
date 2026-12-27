import { useState } from 'react'
import { CHANGELOG } from '../../data/changelog.js'
import Sheet from './Sheet.jsx'

// מספר הגרסה. לחיצה פותחת את "מה חדש".
export default function VersionTag({ className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={`גרסה ${__APP_VERSION__}, מה חדש`} onClick={() => setOpen(true)} className={`num text-xs text-mist active:text-foam ${className}`}>
        <bdi dir="ltr">v{__APP_VERSION__}</bdi>
      </button>
      {open && (
        <Sheet title="מה חדש" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            {CHANGELOG.map(({ version, title, items }) => (
              <section key={version}>
                <h3 className="flex items-baseline gap-2 font-bold">
                  <bdi dir="ltr" className={`num rounded-md px-1.5 text-sm ${version === __APP_VERSION__ ? 'bg-buoy text-deep' : 'bg-raised text-mist'}`}>
                    v{version}
                  </bdi>
                  {title}
                </h3>
                <ul className="mt-1.5 list-disc space-y-1 ps-5 text-sm marker:text-aqua">
                  {items.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}
