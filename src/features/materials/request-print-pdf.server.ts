import { execFile } from 'node:child_process'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import workbookPdfWorker from '@materials/workbook-pdf'
import { PrintError } from './request-print-store.server'

const execFileAsync = promisify(execFile)
export async function findSoffice() {
  if (process.env.MATERIALS_SOFFICE_PATH)
    return process.env.MATERIALS_SOFFICE_PATH
  if (process.platform === 'darwin') {
    const application = '/Applications/LibreOffice.app/Contents/MacOS/soffice'
    try {
      await access(application)
      return application
    } catch {
      /* Also allow PATH installations. */
    }
  }
  return 'soffice'
}
async function readPdf(path: string) {
  const pdf = await readFile(path)
  if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-')))
    throw new Error('Invalid PDF')
  return pdf
}

function conversionTimeout() {
  return new PrintError(
    'Формирование PDF заняло слишком много времени. Упростите шаблон и повторите печать.',
    504,
  )
}

// Printing and document archives have separate queues. Share a single WASM
// process slot so simultaneous exports do not each load a copy of Calc.
let workbookQueue = Promise.resolve()
function convertBundledWorkbook(
  input: string,
  output: string,
  deadline: number,
) {
  const job = workbookQueue.then(async () => {
    const timeout = deadline - Date.now()
    if (timeout <= 0) throw conversionTimeout()
    await execFileAsync(
      process.execPath,
      ['--liftoff-only', workbookPdfWorker, input, output],
      { timeout, killSignal: 'SIGKILL', windowsHide: true },
    )
  })
  workbookQueue = job.catch(() => {})
  return job
}

export async function convertRequestPdf(
  bytes: Buffer,
  options: {
    executable?: string
    timeout?: number
    tempRoot?: string
    inputFormat?: 'xlsx' | 'docx'
  } = {},
) {
  const directory = await mkdtemp(
    resolve(options.tempRoot ?? tmpdir(), 'materials-print-'),
  )
  try {
    const inputFormat = options.inputFormat ?? 'xlsx'
    const input = join(directory, `request.${inputFormat}`)
    await writeFile(input, bytes, { mode: 0o600 })
    const profile = join(directory, 'profile')
    const timeout = options.timeout ?? 45000
    const deadline = Date.now() + timeout
    try {
      // A private profile prevents concurrent conversions from attaching to a user's office process.
      await execFileAsync(
        options.executable ?? (await findSoffice()),
        [
          `-env:UserInstallation=${pathToFileURL(profile).href}`,
          '--headless',
          '--nologo',
          '--nodefault',
          '--norestore',
          '--convert-to',
          inputFormat === 'docx'
            ? 'pdf:writer_pdf_Export'
            : 'pdf:calc_pdf_Export',
          '--outdir',
          directory,
          input,
        ],
        {
          timeout,
          maxBuffer: 1024 * 1024,
          killSignal: 'SIGKILL',
        },
      )
      return await readPdf(join(directory, 'request.pdf'))
    } catch (error) {
      if (inputFormat !== 'xlsx' || (error as { killed?: boolean }).killed)
        throw error
      const output = join(directory, 'workbook.pdf')
      await convertBundledWorkbook(input, output, deadline)
      return await readPdf(output)
    }
  } catch (error) {
    const cause = error as NodeJS.ErrnoException & { killed?: boolean }
    if (error instanceof PrintError) throw error
    if (cause.code === 'ENOENT' && options.inputFormat === 'docx')
      throw new PrintError(
        'Не удалось получить PDF. Установите LibreOffice или укажите MATERIALS_SOFFICE_PATH к программе soffice.',
        503,
      )
    if (cause.killed) throw conversionTimeout()
    throw new PrintError(
      'LibreOffice не смог сформировать PDF. Проверьте шаблон и доступность конвертера.',
      500,
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
