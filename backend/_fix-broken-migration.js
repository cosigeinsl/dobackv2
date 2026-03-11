const fs = require('fs');
const path = require('path');

function walk(dir, files = []) {
  const list = fs.readdirSync(dir);
  for (const f of list) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      if (!['node_modules', 'dist', '.git'].includes(f)) walk(p, files);
    } else if (f.endsWith('.js') || f.endsWith('.ts')) {
      files.push(p);
    }
  }
  return files;
}

const files = walk('.');
let fixed = 0;

for (const f of files) {
  let c = fs.readFileSync(f, 'utf8');
  // Fix: "const xyz\nconst { logger } = require('...'); = rest"
  const bad = c.match(/(\w+)\s*\n(const \{ logger \} = require\([^)]+\)); = (.*?);/);
  if (bad) {
    const [, varname, loggerLine, rest] = bad;
    c = c.replace(
      new RegExp(`${varname}\\s*\\n${loggerLine.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}; = (.*?);`, 's'),
      `${loggerLine};\nconst ${varname} = $1;`
    );
    fs.writeFileSync(f, c);
    fixed++;
    console.log('Fixed:', f);
  }
}

// Simpler fix: replace the broken pattern
const regex = /^(\w+)\s*\n(const \{ logger \} = require\([^)]+\)); = (.*)$/gm;
for (const f of files) {
  let c = fs.readFileSync(f, 'utf8');
  if (regex.test(c)) {
    c = c.replace(regex, (_, v, loggerLine, rest) => `${loggerLine};\nconst ${v} = ${rest}`);
    fs.writeFileSync(f, c);
    fixed++;
    console.log('Fixed:', f);
  }
}

console.log('Total fixed:', fixed);
