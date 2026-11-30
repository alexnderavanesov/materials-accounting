import { useEffect, useRef, useState } from 'react'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {
  EventBus,
  LinkTarget,
  PDFLinkService,
  PDFViewer,
} from 'pdfjs-dist/web/pdf_viewer.mjs'
import 'pdfjs-dist/web/pdf_viewer.css'
import { Button } from '#/components/ui/button'

GlobalWorkerOptions.workerSrc = workerUrl

// The stock link service focuses a text layer when it next renders, which can
// steal focus and scroll back to an old destination after the reader moves on.
class GuideLinkService extends PDFLinkService {
  declare pdfDocument: PDFDocumentProxy | null
  declare pdfViewer: PDFViewer | null

  override async goToDestination(destination: string | Array<unknown>) {
    const pdf = this.pdfDocument
    const viewer = this.pdfViewer
    if (!pdf || !viewer) return
    const target =
      typeof destination === 'string'
        ? await pdf.getDestination(destination)
        : destination
    if (!target?.length) return
    const ref: unknown = target[0]
    let pageNumber: number
    if (typeof ref === 'number') {
      pageNumber = ref + 1
    } else if (
      ref &&
      typeof ref === 'object' &&
      'num' in ref &&
      typeof ref.num === 'number' &&
      'gen' in ref &&
      typeof ref.gen === 'number'
    ) {
      const pageRef = { num: ref.num, gen: ref.gen }
      pageNumber =
        pdf.cachedPageNumber(pageRef) ?? (await pdf.getPageIndex(pageRef)) + 1
    } else {
      return
    }
    if (this.pdfDocument !== pdf) return
    viewer.container.focus({ preventScroll: true })
    viewer.scrollPageIntoView({
      pageNumber,
      destArray: target,
      ignoreDestinationZoom: true,
    })
  }
}

export default function UserGuidePreview({ url }: { url: string }) {
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<PDFViewer | null>(null)
  const [page, setPage] = useState(1)
  const [count, setCount] = useState(0)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!container.current) return
    const abort = new AbortController()
    const eventBus = new EventBus()
    const linkService = new GuideLinkService({
      eventBus,
      externalLinkTarget: LinkTarget.BLANK,
      ignoreDestinationZoom: true,
    })
    const options = {
      container: container.current,
      eventBus,
      linkService,
      abortSignal: abort.signal,
    }
    const pdfViewer = new PDFViewer(options)
    const resize = new ResizeObserver(() => {
      const scale = pdfViewer.currentScaleValue
      if (
        pdfViewer.pagesCount &&
        ['auto', 'page-width', 'page-fit'].includes(scale)
      ) {
        pdfViewer.currentScaleValue = scale
      }
    })
    resize.observe(container.current)
    viewer.current = pdfViewer
    linkService.setViewer(pdfViewer)
    eventBus.on(
      'pagesinit',
      () => {
        pdfViewer.currentScaleValue = 'auto'
        setCount(pdfViewer.pagesCount)
      },
      { signal: abort.signal },
    )
    eventBus.on(
      'pagechanging',
      ({ pageNumber }: { pageNumber: number }) => setPage(pageNumber),
      { signal: abort.signal },
    )
    eventBus.on(
      'pagerendered',
      ({ error: cause }: { error?: unknown }) => {
        if (cause) setError(true)
      },
      { signal: abort.signal },
    )
    const task = getDocument({ url, isEvalSupported: false })
    void task.promise
      .then((pdf) => {
        if (abort.signal.aborted) return
        linkService.setDocument(pdf)
        pdfViewer.setDocument(pdf)
      })
      .catch(() => {
        if (!abort.signal.aborted) setError(true)
      })
    return () => {
      resize.disconnect()
      abort.abort()
      viewer.current = null
      // @ts-expect-error PDFViewer.setDocument(null) is the runtime cleanup API.
      pdfViewer.setDocument(null)
      linkService.setDocument(null)
      void task.destroy()
    }
  }, [url])

  function goToPage(number: number) {
    if (viewer.current) viewer.current.currentPageNumber = number
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded border border-stone-200">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b bg-white p-2">
        <Button
          size="sm"
          variant="outline"
          disabled={!count || page === 1}
          onClick={() => goToPage(1)}
        >
          К оглавлению
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!count || page === 1}
          onClick={() => goToPage(page - 1)}
        >
          Предыдущая
        </Button>
        <span className="text-sm" aria-live="polite">
          Страница {page} из {count || '…'}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={!count || page >= count}
          onClick={() => goToPage(page + 1)}
        >
          Следующая
        </Button>
        <select
          aria-label="Масштаб PDF"
          defaultValue="auto"
          disabled={!count}
          className="h-8 rounded-md border border-stone-200 bg-white px-2 text-xs"
          onChange={(event) => {
            if (viewer.current)
              viewer.current.currentScaleValue = event.target.value
          }}
        >
          <option value="auto">Автомасштаб</option>
          <option value="page-width">По ширине</option>
          <option value="page-fit">Страница целиком</option>
          <option value="1">100 %</option>
          <option value="1.5">150 %</option>
          <option value="2">200 %</option>
        </select>
      </div>
      {error && (
        <p role="alert" className="p-3 text-sm text-red-700">
          Не удалось показать страницу. Руководство можно открыть отдельно или
          скачать.
        </p>
      )}
      <div className="relative min-h-0 flex-1 bg-slate-100">
        <div
          ref={container}
          aria-label="Страницы руководства"
          tabIndex={0}
          className="absolute inset-0 overflow-auto"
        >
          <div className="pdfViewer" />
        </div>
      </div>
    </div>
  )
}
