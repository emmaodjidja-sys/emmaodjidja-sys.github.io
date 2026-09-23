/* Pure-logic test of the particle pool: caps, recycling, aging.
   The pool code is extracted textually from src/stage.js and run in
   a bare vm context, no DOM needed.
   Run: node praxis/evaluation/use/theatre/tests/pool.test.js        */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'stage.js'), 'utf8');

function readFn(name){
  const start = src.indexOf('function ' + name + '(');
  if(start < 0) throw new Error(name + ' not found');
  let i = src.indexOf('{', start), depth = 0;
  for(let k = i; k < src.length; k++){
    if(src[k] === '{') depth++;
    else if(src[k] === '}'){ if(--depth === 0) return src.slice(start, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}

const ctxv = vm.createContext({ Math });
vm.runInContext(readFn('makePool'), ctxv);
vm.runInContext('const p = makePool(10);', ctxv);

let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if(!c){ failures++; console.error('  FAIL  ' + m); } };

vm.runInContext('for(let i=0;i<25;i++) p.spawn(0,0,1,0,1,2,"#fff");', ctxv);
ok(vm.runInContext('p.count()', ctxv) === 10, 'spawn respects cap');
vm.runInContext('p.update(0.5);', ctxv);
ok(vm.runInContext('p.count()', ctxv) === 10, 'alive at half life');
vm.runInContext('p.update(0.6);', ctxv);
ok(vm.runInContext('p.count()', ctxv) === 0, 'all expired after ttl');
vm.runInContext('p.spawn(5,5,0,0,2,1,"#fff");', ctxv);
ok(vm.runInContext('p.count()', ctxv) === 1, 'slots recycle after expiry');

console.log(checks + ' checks, ' + failures + ' failures');
process.exit(failures ? 1 : 0);
