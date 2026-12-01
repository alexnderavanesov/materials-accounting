// The server imports the path. Only the child process loads Calc and its fonts.
module.exports = __filename

async function convert(input, output) {
  const { readFile, writeFile } = require('node:fs/promises')
  const { createConverter } = require('@matbee/libreoffice-converter/server')
  const wasmLoader = require('@matbee/libreoffice-converter/wasm/loader')
  const converter = await createConverter({ wasmLoader })
  const result = await converter.convert(
    await readFile(input),
    {
      inputFormat: 'xlsx',
      outputFormat: 'pdf',
    },
    'request.xlsx',
  )
  await writeFile(output, result.data)
}

if (require.main === module) {
  // Emscripten's pthreads stay alive after the document is written.
  convert(process.argv[2], process.argv[3]).then(
    () => process.exit(0),
    (error) => {
      console.error(error)
      process.exit(1)
    },
  )
}
