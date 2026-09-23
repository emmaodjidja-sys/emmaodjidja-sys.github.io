/* Assembles the theatre from src/ into index.html.
   Edit the files in src/, never index.html: it is overwritten.

   Run: node praxis/evaluation/use/theatre/build.js                       */
const fs = require('fs'), path = require('path');
const S = path.join(__dirname, 'src');
const parts = ['shell.html', 'data.js', 'engine.js', 'stage.js', 'director.js'];

const out = parts.map(p => {
  const fp = path.join(S, p);
  if(!fs.existsSync(fp)) throw new Error('missing source part: ' + p);
  return fs.readFileSync(fp, 'utf8');
}).join('') + '\n</script>\n</body>\n</html>\n';

/* fail loudly rather than shipping a page that cannot parse */
const js = parts.slice(1).map(p => fs.readFileSync(path.join(S, p), 'utf8')).join('');
new (require('vm').Script)(js, { filename: 'theatre.js' });

fs.writeFileSync(path.join(__dirname, 'index.html'), out);
console.log('built index.html  ' + out.length + ' bytes, ' +
            out.split('\n').length + ' lines');
