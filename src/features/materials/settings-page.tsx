import type { ReactNode } from 'react'
import { Button } from '#/components/ui/button'

export function SettingsPage({
  title,
  children,
  toolbar,
  actions,
  footer,
  fill = false,
}: {
  title: string
  children: ReactNode
  toolbar?: ReactNode
  actions?: ReactNode
  footer?: ReactNode
  fill?: boolean
}) {
  return (
    <section
      aria-label={title}
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-stone-200 bg-white"
    >
      <header className="grid shrink-0 gap-3 border-b border-stone-200 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {actions}
        </div>
        {toolbar}
      </header>
      <div
        className={`min-h-0 min-w-0 flex-1 overflow-auto p-4 ${fill ? 'flex flex-col' : ''}`}
      >
        {children}
      </div>
      {footer && (
        <footer className="shrink-0 border-t border-stone-200 bg-white px-4 py-3">
          {footer}
        </footer>
      )}
    </section>
  )
}

export function SettingsActions({
  onSave,
  onCancel,
  saveLabel,
  saveDisabled,
  cancelDisabled,
  children,
}: {
  onSave: () => void
  onCancel: () => void
  saveLabel?: string
  saveDisabled?: boolean
  cancelDisabled?: boolean
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-end">
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button
          type="button"
          aria-label={saveLabel}
          disabled={saveDisabled}
          onClick={onSave}
        >
          Сохранить
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={cancelDisabled}
          onClick={onCancel}
        >
          Отменить изменения
        </Button>
      </div>
      <div className="max-h-20 min-w-0 self-start overflow-auto break-words empty:hidden sm:self-center">
        {children}
      </div>
    </div>
  )
}
