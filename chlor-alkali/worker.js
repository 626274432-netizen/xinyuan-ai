// Run each session in an isolated, in-memory filesystem. No model or data network endpoints.
const init = (async () => {
  importScripts('./py/pyodide.js');
  const [py, source] = await Promise.all([
    loadPyodide({indexURL:new URL('./py/',location.href).href}),
    fetch('./engine.py').then(r=>{if (!r.ok) throw Error('engine '+r.status); return r.text()})
  ]);
  await py.loadPackage('sqlite3');
  py.runPython(source);
  postMessage({ready:true});
  return py;
})();
init.catch(e=>{console.error(e);postMessage({failed:true})});
let queue = Promise.resolve();
self.onmessage = ({data}) => {
  queue = queue.then(async () => {
    const py = await init;
    py.globals.set('wire', JSON.stringify(data.request));
    const result = JSON.parse(await py.runPythonAsync('await handle(wire)'));
    postMessage({id:data.id,...result});
  }).catch(e=>{
    console.error(e); postMessage({id:data.id,error:'本次操作未完成，请检查输入或刷新演示。'});
  });
};
