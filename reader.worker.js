import { loadPyodide } from './vendor/pyodide/pyodide.mjs';

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error('Cannot load ' + path);
  return response;
}
let handle, py;
self.onmessage = async ({data}) => {
  try {
    if (data.init) {
      py = await loadPyodide({indexURL:new URL('./vendor/pyodide/',import.meta.url).href});
      py.FS.mkdirTree('/app/unsheet');
      const {files} = await (await get('engine/manifest.json')).json();
      for (const path of Object.keys(files).filter(p=>p.endsWith('.py'))) {
        py.FS.writeFile('/app/'+path.slice('engine/'.length),new Uint8Array(await (await get(path)).arrayBuffer()));
      }
      py.runPython('import sys; sys.path.insert(0, "/app")');
      py.runPython(await (await get('bridge.py')).text());
      handle = py.globals.get('handle');
      return postMessage(true);
    }
    if (data.file) {
      py.FS.writeFile('/sheet', new Uint8Array(data.bytes));
      delete data.bytes;
    }
    try {
      const result = JSON.parse(handle(JSON.stringify(data)));
      // A run that stops to ask a question has no table to export.
      if (data.run && !result.questions) {
        result.csv = py.FS.readFile('/export');
        py.FS.unlink('/export');
      }
      postMessage(result);
    } finally {
      if (data.file) py.FS.unlink('/sheet');
    }
  } catch (error) { postMessage({error:error.message.trim().split('\n').at(-1)}); }
};
